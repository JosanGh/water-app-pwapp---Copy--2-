const { createClient } = require("@supabase/supabase-js");

const JSON_HEADERS = { "Content-Type": "application/json" };

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

function getSupabaseAuthConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return { error: "missing" };
  }

  try {
    const parsedUrl = new URL(url);
    if (
      !["http:", "https:"].includes(parsedUrl.protocol) ||
      !parsedUrl.hostname
    ) {
      return { error: "invalid_url" };
    }
    return { url: parsedUrl.origin, anonKey };
  } catch {
    return { error: "invalid_url" };
  }
}

const withAuth = (handler) => {
  return async (event, context) => {
    if (event.httpMethod !== "POST") {
      return jsonResponse(405, { error: "Method Not Allowed" });
    }

    const headers = event.headers || {};
    const authHeader = String(
      headers.authorization || headers.Authorization || "",
    ).trim();
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);

    if (!bearerMatch || !bearerMatch[1]) {
      return jsonResponse(401, { error: "Unauthorized. Missing token." });
    }

    const token = bearerMatch[1].trim();
    const authConfig = getSupabaseAuthConfig();
    if (authConfig.error) {
      console.error(
        authConfig.error === "missing"
          ? "Supabase Auth configuration is missing SUPABASE_URL or SUPABASE_ANON_KEY."
          : "Supabase Auth configuration has an invalid SUPABASE_URL.",
      );
      return jsonResponse(500, {
        error:
          authConfig.error === "missing"
            ? "Internal server configuration error."
            : "Server authentication configuration is invalid.",
      });
    }

    let user;
    let supabase;
    try {
      supabase = createClient(authConfig.url, authConfig.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch (error) {
      console.error(
        "Supabase Auth client initialization failed:",
        error?.name || "Error",
        error?.message || "Unknown initialization error",
      );
      return jsonResponse(500, {
        error: "Server authentication configuration is invalid.",
      });
    }

    try {
      const { data, error } = await supabase.auth.getUser(token);

      if (error || !data?.user) {
        const message = String(error?.message || "").toLowerCase();
        if (message.includes("expired")) {
          return jsonResponse(401, { error: "TokenExpired" });
        }
        if (
          Number(error?.status) >= 500 ||
          error?.name === "AuthRetryableFetchError"
        ) {
          console.error(
            "Supabase Auth returned a server error while validating a session:",
            error?.status || "unknown status",
            error?.message || "Unknown Supabase Auth error",
          );
          return jsonResponse(503, {
            error: "Supabase Auth is temporarily unavailable. Please retry.",
          });
        }
        return jsonResponse(401, {
          error: "Malformed, expired, or invalid token.",
        });
      }

      user = data.user;
    } catch (error) {
      console.error(
        "Supabase Auth request failed while validating a session:",
        error?.name || "Error",
        error?.message || "Unknown request error",
        error?.cause?.message || "",
      );
      return jsonResponse(503, {
        error:
          "Could not reach Supabase Auth to validate your session. Check the server Supabase URL and retry.",
      });
    }

    // Run wrapped handler outside the auth try/catch so handler errors aren't masked
    const nextContext = {
      ...(context || {}),
      user: {
        userId: user.id,
        email: user.email,
        role: user.role,
        token,
      },
    };

    return await handler(event, nextContext);
  };
};

module.exports = withAuth;
