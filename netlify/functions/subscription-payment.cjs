const crypto = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const withAuth = require("./utils/authMiddleware.cjs");

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

function respond(statusCode, body) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

function parseBody(event) {
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || "", "base64").toString("utf8")
    : event.body || "";
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error("Server Supabase configuration is missing.");
  }
  return { url, anonKey, serviceRoleKey };
}

async function initializePayment(event, context, payload) {
  const { organizationId, productId, planType } = payload || {};
  if (
    typeof organizationId !== "string" ||
    typeof productId !== "string" ||
    !["monthly", "yearly", "one-time"].includes(planType)
  ) {
    return respond(400, { error: "Choose a workspace and valid plan." });
  }
  if (!context.user.email) {
    return respond(400, { error: "A verified account email is required." });
  }

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  const appUrl =
    process.env.URL ||
    process.env.DEPLOY_PRIME_URL ||
    process.env.PUBLIC_APP_URL;
  if (!paystackSecret || !appUrl) {
    console.error(
      "Subscription checkout requires PAYSTACK_SECRET_KEY and a public app URL.",
    );
    return respond(503, {
      error: "Online subscription payments are not configured yet.",
    });
  }

  const { url, anonKey } = getSupabaseConfig();
  const userClient = createClient(url, anonKey, {
    global: {
      headers: { Authorization: `Bearer ${context.user.token}` },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const reference = `ws_${crypto.randomBytes(20).toString("hex")}`;
  const { data: attemptData, error: attemptError } = await userClient.rpc(
    "create_workspace_subscription_payment_attempt",
    {
      p_organization_id: organizationId,
      p_product_id: productId,
      p_plan_type: planType,
      p_reference: reference,
    },
  );
  if (attemptError) {
    return respond(400, { error: attemptError.message });
  }

  const attempt = Array.isArray(attemptData) ? attemptData[0] : attemptData;
  const amount = Number(attempt?.amount_minor);
  if (!attempt?.reference || !Number.isSafeInteger(amount) || amount <= 0) {
    console.error("Subscription payment attempt returned invalid pricing.");
    return respond(500, { error: "Could not prepare the subscription amount." });
  }

  let gatewayResponse;
  try {
    gatewayResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: context.user.email,
        amount,
        currency: attempt.currency,
        reference: attempt.reference,
        callback_url: `${appUrl.replace(/\/+$/, "")}/?subscription_payment=1`,
        metadata: {
          organization_id: organizationId,
          product_id: productId,
          plan_type: planType,
        },
      }),
    });
  } catch (error) {
    console.error("Paystack initialization request failed:", error.message);
    return respond(502, {
      error: "Could not connect to Paystack. Please try again.",
    });
  }

  const gatewayResult = await gatewayResponse.json().catch(() => null);
  if (!gatewayResponse.ok || !gatewayResult?.status) {
    console.error(
      "Paystack rejected subscription initialization:",
      gatewayResult?.message || gatewayResponse.status,
    );
    return respond(502, {
      error: gatewayResult?.message || "Paystack could not start checkout.",
    });
  }

  const authorizationUrl = gatewayResult?.data?.authorization_url;
  if (typeof authorizationUrl !== "string") {
    console.error("Paystack returned no authorization URL.");
    return respond(502, { error: "Paystack did not return a checkout link." });
  }

  return respond(200, {
    authorizationUrl,
    reference: attempt.reference,
  });
}

async function verifyPayment(context, payload) {
  const reference =
    typeof payload?.reference === "string" ? payload.reference.trim() : "";
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(reference)) {
    return respond(400, { error: "A valid payment reference is required." });
  }

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackSecret) {
    console.error("Subscription verification requires PAYSTACK_SECRET_KEY.");
    return respond(503, {
      error: "Online subscription verification is not configured.",
    });
  }

  const { url, serviceRoleKey } = getSupabaseConfig();
  const serviceClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: attempt, error: attemptError } = await serviceClient
    .from("workspace_subscription_payment_attempts")
    .select(
      "reference, organization_id, product_id, user_id, amount_minor, currency, status, gateway_transaction_id",
    )
    .eq("reference", reference)
    .eq("user_id", context.user.userId)
    .maybeSingle();

  if (attemptError) {
    console.error("Could not load subscription payment attempt:", attemptError.message);
    return respond(500, { error: "Could not verify this subscription payment." });
  }
  if (!attempt) {
    return respond(404, { error: "This payment reference was not found." });
  }
  if (attempt.status === "paid") {
    return respond(200, {
      status: "success",
      productId: attempt.product_id,
      organizationId: attempt.organization_id,
    });
  }

  let verificationResponse;
  try {
    verificationResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${paystackSecret}` },
      },
    );
  } catch (error) {
    console.error("Paystack verification request failed:", error.message);
    return respond(502, {
      error: "Could not connect to Paystack to verify payment.",
    });
  }

  const verification = await verificationResponse.json().catch(() => null);
  const transaction = verification?.data;
  if (
    !verificationResponse.ok ||
    verification?.status !== true ||
    transaction?.status !== "success" ||
    String(transaction?.reference || "") !== reference ||
    Number(transaction?.amount) !== Number(attempt.amount_minor) ||
    String(transaction?.currency || "").toUpperCase() !== attempt.currency
  ) {
    return respond(402, {
      error:
        verification?.message ||
        "Paystack has not confirmed the full subscription payment.",
    });
  }

  const gatewayEmail = String(transaction?.customer?.email || "").toLowerCase();
  if (gatewayEmail !== String(context.user.email || "").toLowerCase()) {
    return respond(403, {
      error: "The Paystack payer email does not match the signed-in account.",
    });
  }

  const { data: activated, error: activationError } = await serviceClient.rpc(
    "finalize_workspace_subscription_payment",
    {
      p_reference: reference,
      p_gateway_transaction_id: String(transaction.id),
      p_amount_minor: Number(transaction.amount),
      p_currency: String(transaction.currency).toUpperCase(),
    },
  );
  if (activationError) {
    console.error(
      "Verified subscription payment could not be activated:",
      activationError.message,
    );
    return respond(500, {
      error: "Payment was verified, but workspace activation did not complete. Contact support with your payment reference.",
      reference,
    });
  }

  const activation = Array.isArray(activated) ? activated[0] : activated;
  return respond(200, {
    status: "success",
    productId: activation?.product_id || attempt.product_id,
    organizationId: activation?.organization_id || attempt.organization_id,
  });
}

const handler = async (event, context) => {
  if (!event.body) {
    return respond(400, { error: "A request body is required." });
  }
  const payload = parseBody(event);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return respond(400, { error: "Request body must be valid JSON." });
  }

  if (payload.action === "initialize") {
    return initializePayment(event, context, payload);
  }
  if (payload.action === "verify") {
    return verifyPayment(context, payload);
  }
  return respond(400, { error: "Choose initialize or verify payment action." });
};

exports.handler = withAuth(handler);
