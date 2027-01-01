import { createClient } from "npm:@supabase/supabase-js@2";

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function requiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

function getServiceKey() {
  const explicit = Deno.env.get("PAYMENT_SERVICE_ROLE_KEY") ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (explicit) return explicit;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    if (typeof keys?.default === "string") return keys.default;
  } catch {
    // Fall through to the configuration error below.
  }
  throw new Error("Missing server Supabase service key");
}

async function hmacHex(payload: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeHexEqual(expected: string, supplied: string) {
  if (!/^[a-f0-9]{128}$/i.test(supplied) || supplied.length !== expected.length) {
    return false;
  }
  let difference = 0;
  for (let i = 0; i < expected.length; i += 1) {
    difference |= expected.charCodeAt(i) ^ supplied.toLowerCase().charCodeAt(i);
  }
  return difference === 0;
}

async function validTimestampedSignature(
  rawBody: string,
  header: string,
  signingSecret: string,
) {
  const fields = header.split(",").map((part) => part.trim());
  const timestampField = fields.find((part) => part.startsWith("t="));
  const timestamp = Number(timestampField?.slice(2));
  if (!Number.isSafeInteger(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return false;
  }

  const signatures = fields
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3).split(":").at(-1) || "");
  if (signatures.length === 0) return false;

  const expected = await hmacHex(`${timestamp}.${rawBody}`, signingSecret);
  return signatures.some((signature) => constantTimeHexEqual(expected, signature));
}

async function validLegacySignature(rawBody: string, signature: string, secret: string) {
  const expected = await hmacHex(rawBody, secret);
  return constantTimeHexEqual(expected, signature);
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { error: "Method Not Allowed" });

  try {
    const rawBody = await request.text();
    const paystackSecret = requiredEnv("PAYSTACK_SECRET_KEY");
    const timestampedSignature = request.headers.get("paystack-signature");
    const legacySignature = request.headers.get("x-paystack-signature");
    const signatureIsValid = timestampedSignature
      ? await validTimestampedSignature(
        rawBody,
        timestampedSignature,
        requiredEnv("PAYSTACK_WEBHOOK_SIGNING_SECRET"),
      )
      : Boolean(
        legacySignature &&
          await validLegacySignature(rawBody, legacySignature, paystackSecret),
      );
    if (!signatureIsValid) {
      return json(401, { error: "Invalid Paystack signature." });
    }

    const event = JSON.parse(rawBody);
    if (event?.event !== "charge.success") return json(200, { received: true });

    const transaction = event?.data;
    const reference = String(transaction?.reference || "");
    if (!/^[A-Za-z0-9_-]{16,100}$/.test(reference)) {
      return json(400, { error: "Invalid payment reference." });
    }

    const supabase = createClient(
      requiredEnv("SUPABASE_URL"),
      getServiceKey(),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: subscriptionAttempt, error: lookupError } = await supabase
      .from("workspace_subscription_payment_attempts")
      .select("reference, amount_minor, currency, status")
      .eq("reference", reference)
      .maybeSingle();
    if (lookupError) {
      console.error("Could not load payment attempt for webhook.", lookupError);
      return json(500, { error: "Could not load payment attempt." });
    }
    let paymentKind: "subscription" | "branch_addon" | "workspace_payments" = "subscription";
    let attempt = subscriptionAttempt;
    if (!attempt) {
      const { data: branchAttempt, error: branchLookupError } = await supabase
        .from("workspace_branch_addon_payment_attempts")
        .select("reference, amount_minor, currency, status")
        .eq("reference", reference)
        .maybeSingle();
      if (branchLookupError) {
        console.error("Could not load branch add-on payment attempt.", branchLookupError);
        return json(500, { error: "Could not load payment attempt." });
      }
      if (branchAttempt) {
        paymentKind = "branch_addon";
        attempt = branchAttempt;
      }
    }
    if (!attempt) {
      const { data: paymentsAttempt, error: paymentsLookupError } = await supabase
        .from("workspace_payments_addon_attempts")
        .select("reference, amount_minor, currency, status")
        .eq("reference", reference)
        .maybeSingle();
      if (paymentsLookupError) {
        console.error("Could not load Payments add-on attempt.", paymentsLookupError);
        return json(500, { error: "Could not load payment attempt." });
      }
      if (paymentsAttempt) {
        paymentKind = "workspace_payments";
        attempt = paymentsAttempt;
      }
    }
    if (!attempt) return json(404, { error: "Unknown payment reference." });
    if (attempt.status === "paid") return json(200, { received: true, alreadyFinalized: true });

    // A signed webhook is authentic, and the verify call checks current status
    // and exact amount/currency before the database finalization RPC runs.
    const verifyResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackSecret}` } },
    );
    const verified = await verifyResponse.json().catch(() => null);
    const paid = verified?.data;
    if (
      !verifyResponse.ok || verified?.status !== true || paid?.status !== "success" ||
      paid?.id == null ||
      String(paid?.reference || "") !== reference ||
      Number(paid?.amount) !== Number(attempt.amount_minor) ||
      String(paid?.currency || "").toUpperCase() !== String(attempt.currency).toUpperCase()
    ) {
      console.error("Webhook transaction did not match its payment attempt.", { reference });
      return json(409, { error: "Verified transaction does not match payment attempt." });
    }

    const { error: finalizeError } = await supabase.rpc(
      paymentKind === "branch_addon"
        ? "finalize_workspace_branch_addon_payment"
        : paymentKind === "workspace_payments"
          ? "finalize_workspace_payments_addon_payment"
          : "finalize_workspace_subscription_payment",
      {
        p_reference: reference,
        p_gateway_transaction_id: String(paid.id),
        p_amount_minor: Number(paid.amount),
        p_currency: String(paid.currency).toUpperCase(),
      },
    );
    if (finalizeError) {
      console.error("Could not finalize webhook payment.", { reference, error: finalizeError });
      return json(500, { error: "Payment verified but activation failed." });
    }
    return json(200, { received: true });
  } catch (error) {
    console.error("Paystack webhook failed.", error);
    return json(500, { error: "Webhook processing failed." });
  }
});
