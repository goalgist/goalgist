/**
 * The origin the browser actually used (for example http://127.0.0.1:3000 rather than the server's own
 * hostname), so redirects stay on the host that holds the session cookie.
 */
export function requestOrigin(request: Request): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}
