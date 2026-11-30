/**
 * The extension calls the API from a chrome-extension:// origin, so API routes answer CORS.
 * EXTENSION_ORIGINS is a comma-separated allowlist; the default is the pinned dev extension ID.
 */
const allowedOrigins = (process.env.EXTENSION_ORIGINS ?? "chrome-extension://pcejfadnkemngelibgnbpifcfgkamnep")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

export function preflight(request: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function json(request: Request, body: unknown, status = 200) {
  return Response.json(body, { status, headers: corsHeaders(request) });
}
