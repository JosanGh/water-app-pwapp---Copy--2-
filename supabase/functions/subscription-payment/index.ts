import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};

function respond(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders,
  });
}

function getDefaultKey(name: string) {
  const raw = Deno.env.get(name);
  if (!raw) return "";
  try {
    const keys = JSON.parse(raw);
    return typeof keys?.default === "string" ? keys.default : "";
  } catch {
    return "";
  }
}

function getSupabaseUrl() {
  return Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL") || "";
}

function getPublishableKey() {
  return (
    getDefaultKey("SUPABASE_PUBLISHABLE_KEYS") ||
    Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("VITE_SUPABASE_ANON_KEY") ||
    ""
  );
}

function getSecretKey() {
  return (
    // The finalization RPC is EXECUTE-granted only to service_role. Accept
    // either the legacy JWT or current Supabase secret API key.
    Deno.env.get("PAYMENT_SERVICE_ROLE_KEY") ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
    getDefaultKey("SUPABASE_SECRET_KEYS") ||
    ""
  );
}

function getUserClient(token: string) {
  const url = getSupabaseUrl();
  const publishableKey = getPublishableKey();
  if (!url || !publishableKey) {
    throw new Error("Server Supabase configuration is missing.");
  }
  return createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAdminClient() {
  const url = getSupabaseUrl();
  const secretKey = getSecretKey();
  if (!url || !secretKey) {
    throw new Error("Server Supabase configuration is missing.");
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getPaystackSecret() {
  const paystackSecret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!paystackSecret) {
    throw new Error("Online subscription payments are not configured yet.");
  }
  return paystackSecret;
}

function getCallbackUrl() {
  const appUrl = Deno.env.get("PUBLIC_APP_URL");
  if (!appUrl) {
    throw new Error("Online subscription payments are not configured yet.");
  }
  let callbackUrl: string;
  try {
    callbackUrl = new URL("/?subscription_payment=1", appUrl).toString();
  } catch {
    throw new Error("The public application URL is invalid.");
  }
  return callbackUrl;
}

async function initializePayment(
  token: string,
  user: { email?: string; email_confirmed_at?: string | null },
  payload: Record<string, unknown>,
) {
  const { organizationId, productId, planType, schoolLevelCategory } = payload;
  if (
    typeof organizationId !== "string" ||
    typeof productId !== "string" ||
    !["monthly", "yearly", "one-time"].includes(String(planType))
  ) {
    return respond(400, { error: "Choose a workspace and valid plan." });
  }
  if (!user.email || !user.email_confirmed_at) {
    return respond(400, { error: "A verified account email is required." });
  }

  const paystackSecret = getPaystackSecret();
  const callbackUrl = getCallbackUrl();
  const userClient = getUserClient(token);
  const randomBytes = new Uint8Array(20);
  crypto.getRandomValues(randomBytes);
  const reference = `ws_${Array.from(randomBytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("")}`;

  const rpcName = productId === "school" && typeof schoolLevelCategory === "string"
    ? "create_school_category_subscription_payment_attempt"
    : "create_workspace_subscription_payment_attempt";
  const rpcArgs = rpcName === "create_school_category_subscription_payment_attempt"
    ? {
      p_organization_id: organizationId,
      p_school_level_category: schoolLevelCategory,
      p_plan_type: planType,
      p_reference: reference,
    }
    : {
      p_organization_id: organizationId,
      p_product_id: productId,
      p_plan_type: planType,
      p_reference: reference,
    };
  const { data: attemptData, error: attemptError } = await userClient.rpc(rpcName, rpcArgs);
  if (attemptError) return respond(400, { error: attemptError.message });

  const attempt = Array.isArray(attemptData) ? attemptData[0] : attemptData;
  const amount = Number(attempt?.amount_minor);
  if (!attempt?.reference || !Number.isSafeInteger(amount) || amount <= 0) {
    console.error("Subscription payment attempt returned invalid pricing.");
    return respond(500, { error: "Could not prepare the subscription amount." });
  }

  let gatewayResponse: Response;
  try {
    gatewayResponse = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${paystackSecret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          amount,
          currency: attempt.currency,
          reference: attempt.reference,
          callback_url: callbackUrl,
          metadata: {
            organization_id: organizationId,
            product_id: productId,
            plan_type: planType,
          },
        }),
      },
    );
  } catch (error) {
    console.error("Paystack initialization request failed:", error);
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

  return respond(200, { authorizationUrl, reference: attempt.reference });
}

async function initializeBranchAddonPayment(
  user: { email?: string; email_confirmed_at?: string | null },
  payload: Record<string, unknown>,
) {
  const { organizationId, productId, planType } = payload;
  const additionalBranchCount = Number(payload.additionalBranchCount);
  if (
    typeof organizationId !== "string" || typeof productId !== "string" ||
    !["monthly", "yearly", "one-time"].includes(String(planType)) ||
    !Number.isInteger(additionalBranchCount) || additionalBranchCount < 1 || additionalBranchCount > 100
  ) return respond(400, { error: "Choose a workspace and 1 to 100 branch slots." });
  if (!user.email || !user.email_confirmed_at) {
    return respond(400, { error: "A verified account email is required." });
  }

  const paystackSecret = getPaystackSecret();
  const callbackUrl = new URL("/?subscription_payment=1&payment_kind=branch_addon", getCallbackUrl()).toString();
  const userClient = getUserClient(String(payload.accessToken || ""));
  const randomBytes = new Uint8Array(20);
  crypto.getRandomValues(randomBytes);
  const reference = `ba_${Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  const { data, error } = await userClient.rpc("create_workspace_branch_addon_payment_attempt", {
    p_organization_id: organizationId,
    p_product_id: productId,
    p_additional_branch_count: additionalBranchCount,
    p_plan_type: planType,
    p_reference: reference,
  });
  if (error) return respond(400, { error: error.message });
  const attempt = Array.isArray(data) ? data[0] : data;
  const amount = Number(attempt?.amount_minor);
  if (!attempt?.reference || !Number.isSafeInteger(amount) || amount <= 0) {
    return respond(500, { error: "Could not prepare the branch add-on amount." });
  }
  let response: Response;
  try {
    response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${paystackSecret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: user.email,
        amount,
        currency: attempt.currency,
        reference: attempt.reference,
        callback_url: callbackUrl,
        metadata: {
          organization_id: organizationId,
          product_id: productId,
          payment_type: "branch_addon",
          additional_branch_count: additionalBranchCount,
        },
      }),
    });
  } catch (error) {
    console.error("Paystack branch add-on initialization failed:", error);
    return respond(502, { error: "Could not connect to Paystack. Please try again." });
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.status !== true || typeof result?.data?.authorization_url !== "string") {
    return respond(502, { error: result?.message || "Paystack could not start branch add-on checkout." });
  }
  return respond(200, { authorizationUrl: result.data.authorization_url, reference: attempt.reference });
}

async function initializePaymentsAddonPayment(
  token: string,
  user: { id: string; email?: string; email_confirmed_at?: string | null },
  payload: Record<string, unknown>,
) {
  const { organizationId, productId, planType } = payload;
  if (typeof organizationId !== "string" || typeof productId !== "string" || !["monthly", "yearly", "one-time"].includes(String(planType))) {
    return respond(400, { error: "Choose a workspace and valid Payments plan." });
  }
  if (!user.email || !user.email_confirmed_at) return respond(400, { error: "A verified account email is required." });
  const client = getUserClient(token);
  const randomBytes = new Uint8Array(20);
  crypto.getRandomValues(randomBytes);
  const reference = `pa_${Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  const { data, error } = await client.rpc("create_workspace_payments_addon_attempt", {
    p_organization_id: organizationId, p_product_id: productId, p_plan_type: planType, p_reference: reference,
  });
  if (error) return respond(400, { error: error.message });
  const attempt = Array.isArray(data) ? data[0] : data;
  const amount = Number(attempt?.amount_minor);
  if (!attempt?.reference || !Number.isSafeInteger(amount) || amount <= 0) return respond(500, { error: "Could not prepare the Payments access amount." });
  const gatewayResponse = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${getPaystackSecret()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, amount, currency: attempt.currency, reference: attempt.reference,
      callback_url: new URL("/?subscription_payment=1&payment_kind=workspace_payments", getCallbackUrl()).toString(),
      metadata: { organization_id: organizationId, product_id: productId, payment_type: "workspace_payments_addon", plan_type: planType } }),
  });
  const result = await gatewayResponse.json().catch(() => null);
  if (!gatewayResponse.ok || result?.status !== true || typeof result?.data?.authorization_url !== "string") {
    return respond(502, { error: result?.message || "Paystack could not start Payments access checkout." });
  }
  return respond(200, { authorizationUrl: result.data.authorization_url, reference: attempt.reference });
}

async function verifyPaymentsAddonPayment(user: { id: string; email?: string; email_confirmed_at?: string | null }, payload: Record<string, unknown>) {
  const reference = typeof payload.reference === "string" ? payload.reference.trim() : "";
  if (!/^pa_[A-Za-z0-9_-]{16,100}$/.test(reference)) return respond(400, { error: "A valid Payments access reference is required." });
  if (!user.email || !user.email_confirmed_at) return respond(403, { error: "Verify your account email before checking payment." });
  const client = getAdminClient();
  const { data: attempt, error } = await client.from("workspace_payments_addon_attempts")
    .select("reference,organization_id,product_id,user_id,amount_minor,currency,status,gateway_transaction_id")
    .eq("reference", reference).eq("user_id", user.id).maybeSingle();
  if (error) return respond(500, { error: "Could not verify Payments access checkout." });
  if (!attempt) return respond(404, { error: "Payments access reference was not found." });
  if (attempt.status !== "paid") {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${getPaystackSecret()}` } });
    const verified = await response.json().catch(() => null);
    const transaction = verified?.data;
    if (!response.ok || verified?.status !== true || transaction?.status !== "success" || transaction?.id == null ||
      String(transaction?.reference || "") !== reference || Number(transaction?.amount) !== Number(attempt.amount_minor) ||
      String(transaction?.currency || "").toUpperCase() !== attempt.currency ||
      String(transaction?.customer?.email || "").toLowerCase() !== String(user.email).toLowerCase()) {
      return respond(402, { error: "Paystack has not confirmed the full Payments access payment." });
    }
    const { error: finalizeError } = await client.rpc("finalize_workspace_payments_addon_payment", {
      p_reference: reference, p_gateway_transaction_id: String(transaction.id),
      p_amount_minor: Number(transaction.amount), p_currency: String(transaction.currency).toUpperCase(),
    });
    if (finalizeError) return respond(500, { error: "Payment was verified but Payments access could not be activated. Contact support with the reference.", reference });
  }
  return respond(200, { status: "success", paymentKind: "workspace_payments", productId: attempt.product_id, organizationId: attempt.organization_id });
}

async function verifyPayment(
  user: { id: string; email?: string; email_confirmed_at?: string | null },
  payload: Record<string, unknown>,
) {
  const reference =
    typeof payload.reference === "string" ? payload.reference.trim() : "";
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(reference)) {
    return respond(400, { error: "A valid payment reference is required." });
  }
  if (!user.email || !user.email_confirmed_at) {
    return respond(403, { error: "Verify your account email before checking payment." });
  }

  const paystackSecret = getPaystackSecret();
  const serviceClient = getAdminClient();
  const { data: attempt, error: attemptError } = await serviceClient
    .from("workspace_subscription_payment_attempts")
    .select(
      "reference, organization_id, product_id, user_id, amount_minor, currency, status, gateway_transaction_id",
    )
    .eq("reference", reference)
    .eq("user_id", user.id)
    .maybeSingle();

  if (attemptError) {
    console.error("Could not load subscription payment attempt:", attemptError);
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

  let verificationResponse: Response;
  try {
    verificationResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackSecret}` } },
    );
  } catch (error) {
    console.error("Paystack verification request failed:", error);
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
    transaction?.id == null ||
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
  if (gatewayEmail !== String(user.email || "").toLowerCase()) {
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
      "Verified payment could not be activated:",
      activationError,
    );
    return respond(500, {
      error:
        "Payment was verified, but workspace activation did not complete. Contact support with your payment reference.",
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

async function verifyBranchAddonPayment(
  user: { id: string; email?: string; email_confirmed_at?: string | null },
  payload: Record<string, unknown>,
) {
  const reference = typeof payload.reference === "string" ? payload.reference.trim() : "";
  if (!/^ba_[A-Za-z0-9_-]{16,100}$/.test(reference)) {
    return respond(400, { error: "A valid branch add-on payment reference is required." });
  }
  if (!user.email || !user.email_confirmed_at) {
    return respond(403, { error: "Verify your account email before checking payment." });
  }
  const serviceClient = getAdminClient();
  const { data: attempt, error } = await serviceClient
    .from("workspace_branch_addon_payment_attempts")
    .select("reference, organization_id, product_id, user_id, amount_minor, currency, status, gateway_transaction_id, additional_branch_count")
    .eq("reference", reference)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return respond(500, { error: "Could not verify this branch add-on payment." });
  if (!attempt) return respond(404, { error: "This branch add-on payment was not found." });
  if (attempt.status !== "paid") {
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${getPaystackSecret()}` } },
    );
    const verified = await response.json().catch(() => null);
    const transaction = verified?.data;
    if (
      !response.ok || verified?.status !== true || transaction?.status !== "success" ||
      transaction?.id == null || String(transaction?.reference || "") !== reference ||
      Number(transaction?.amount) !== Number(attempt.amount_minor) ||
      String(transaction?.currency || "").toUpperCase() !== attempt.currency ||
      String(transaction?.customer?.email || "").toLowerCase() !== String(user.email).toLowerCase()
    ) return respond(402, { error: "Paystack has not confirmed the full branch add-on payment." });

    const { error: finalizeError } = await serviceClient.rpc("finalize_workspace_branch_addon_payment", {
      p_reference: reference,
      p_gateway_transaction_id: String(transaction.id),
      p_amount_minor: Number(transaction.amount),
      p_currency: String(transaction.currency).toUpperCase(),
    });
    if (finalizeError) {
      console.error("Verified branch add-on payment could not be applied:", finalizeError);
      return respond(500, { error: "Payment was verified but branch access could not be applied. Contact support with your payment reference.", reference });
    }
  }
  return respond(200, {
    status: "success",
    paymentKind: "branch_addon",
    organizationId: attempt.organization_id,
    productId: attempt.product_id,
    additionalBranchCount: attempt.additional_branch_count,
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return respond(405, { error: "Method Not Allowed" });
  }

  const match = /^Bearer\s+(.+)$/i.exec(
    request.headers.get("authorization")?.trim() || "",
  );
  if (!match?.[1]) {
    return respond(401, { error: "Unauthorized. Missing token." });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return respond(400, { error: "Request body must be valid JSON." });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return respond(400, { error: "Request body must be valid JSON." });
  }

  try {
    const userClient = getUserClient(match[1].trim());
    const { data, error } = await userClient.auth.getUser(match[1].trim());
    if (error || !data.user) {
      return respond(401, { error: "Malformed, expired, or invalid token." });
    }

    const action = (payload as Record<string, unknown>).action;
    if (action === "initialize") {
      return await initializePayment(
        match[1].trim(),
        {
          email: data.user.email,
          email_confirmed_at: data.user.email_confirmed_at,
        },
        payload as Record<string, unknown>,
      );
    }
    if (action === "initialize-branch-addon") {
      return await initializeBranchAddonPayment(
        { email: data.user.email, email_confirmed_at: data.user.email_confirmed_at },
        { ...(payload as Record<string, unknown>), accessToken: match[1].trim() },
      );
    }
    if (action === "initialize-workspace-payments") {
      return await initializePaymentsAddonPayment(match[1].trim(), { id: data.user.id, email: data.user.email, email_confirmed_at: data.user.email_confirmed_at }, payload as Record<string, unknown>);
    }
    if (action === "verify") {
      return await verifyPayment(
        {
          id: data.user.id,
          email: data.user.email,
          email_confirmed_at: data.user.email_confirmed_at,
        },
        payload as Record<string, unknown>,
      );
    }
    if (action === "verify-branch-addon") {
      return await verifyBranchAddonPayment(
        { id: data.user.id, email: data.user.email, email_confirmed_at: data.user.email_confirmed_at },
        payload as Record<string, unknown>,
      );
    }
    if (action === "verify-workspace-payments") {
      return await verifyPaymentsAddonPayment({ id: data.user.id, email: data.user.email, email_confirmed_at: data.user.email_confirmed_at }, payload as Record<string, unknown>);
    }
    return respond(400, { error: "Choose a supported payment action." });
  } catch (error) {
    console.error("Subscription payment function failed:", error);
    return respond(500, { error: "Subscription payment could not be processed." });
  }
});
