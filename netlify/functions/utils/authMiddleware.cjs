const { createClient } = require("@supabase/supabase-js");

const JSON_HEADERS = { "Content-Type": "application/json" };

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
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
    const supabaseUrl =
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error(
        "Critical Error: SUPABASE_URL or SUPABASE_ANON_KEY environment variable is missing.",
      );
      return jsonResponse(500, {
        error: "Internal server configuration error.",
      });
    }

    let user;
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabase.auth.getUser(token);

      if (error || !data?.user) {
        const message = String(error?.message || "").toLowerCase();
        if (message.includes("expired")) {
          return jsonResponse(401, { error: "TokenExpired" });
        }
        return jsonResponse(401, {
          error: "Malformed, expired, or invalid token.",
        });
      }

      user = data.user;
    } catch (error) {
      console.error("Auth Verification Failure:", error?.message || error);
      return jsonResponse(500, {
        error: "Internal server authentication error",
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
