const { createClient } = require("@supabase/supabase-js");
const withAuth = require("./utils/authMiddleware.cjs");

const JSON_HEADERS = { "Content-Type": "application/json" };
const MAX_CHANGES = 10000;

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

const syncHandler = async (event, context) => {
  try {
    const userId = context?.user?.userId;
    const token = context?.user?.token;
    if (!userId || !token) {
      return jsonResponse(401, { error: "Unauthorized user context." });
    }

    if (!event.body) {
      return jsonResponse(400, { error: "Missing request body." });
    }

    const rawBody = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body;

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonResponse(400, { error: "Invalid JSON format." });
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse(400, { error: "Request body must be a JSON object." });
    }

    const { organizationId, productId, changes } = payload;
    if (
      !organizationId ||
      !productId ||
      !Array.isArray(changes) ||
      changes.length === 0
    ) {
      return jsonResponse(400, {
        error: "organizationId, productId, and non-empty changes are required.",
      });
    }

    if (changes.length > MAX_CHANGES) {
      return jsonResponse(413, {
        error: `Batch exceeds maximum of ${MAX_CHANGES} changes.`,
      });
    }

    const supabaseUrl =
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse(500, {
        error: "Server Supabase configuration is missing.",
      });
    }

    // Use the verified caller token so Supabase RLS and auth.uid() remain enforced
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { error } = await supabase.rpc(
      "apply_organization_record_changes_batched",
      {
        p_organization_id: organizationId,
        p_product_id: productId,
        p_changes: changes,
      },
    );

    if (error) {
      const isConflict = String(error.message || "").includes("SYNC_CONFLICT");
      console.error("Background sync RPC failed:", error.message);
      return jsonResponse(isConflict ? 409 : 400, {
        error: error.message || "Sync failed.",
        conflict: isConflict,
      });
    }

    return jsonResponse(200, {
      status: "Synced",
      processed: changes.length,
    });
  } catch (error) {
    console.error("Background handler processing crash:", error);
    return jsonResponse(500, { error: "Internal Server Processing Error" });
  }
};

exports.handler = withAuth(syncHandler);