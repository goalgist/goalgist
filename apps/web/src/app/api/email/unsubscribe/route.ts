import { setEmailOptOut } from "@/lib/email/preferences";

/**
 * One-click unsubscribe (RFC 8058): mail apps POST here from the List-Unsubscribe header.
 * Only POST changes anything, so link scanners that open URLs can't unsubscribe people.
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const done = await setEmailOptOut(token, true);
  return Response.json({ unsubscribed: done }, { status: done ? 200 : 404 });
}
