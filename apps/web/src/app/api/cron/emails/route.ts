import { runEmailJob } from "@/lib/email/job";
import type { EmailKind } from "@/lib/email/schedule";
import { appUrl } from "@/lib/email/app-url";

export const maxDuration = 300;

const KINDS: EmailKind[] = ["digest", "nudge", "checkin"];

/**
 * The daily email run (Vercel cron, see vercel.json). Vercel sends "Authorization: Bearer $CRON_SECRET".
 *
 * Query options:
 * - dry=1: plan and render without sending.
 * - Development only: now=<ISO date> to pretend it's another day, email=<address> for one user,
 *   and kind=digest|nudge|checkin with goal=<id> to send one email regardless of the schedule.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const dev = process.env.NODE_ENV !== "production";
  const nowParam = dev ? params.get("now") : null;
  const now = nowParam ? new Date(nowParam) : new Date();
  if (Number.isNaN(now.getTime())) return Response.json({ error: "now must be an ISO date" }, { status: 400 });

  const kind = dev ? (params.get("kind") as EmailKind | null) : null;
  const goalId = dev ? params.get("goal") : null;
  if (kind && (!KINDS.includes(kind) || !goalId)) {
    return Response.json({ error: "kind needs one of digest, nudge, checkin and a goal id" }, { status: 400 });
  }

  const result = await runEmailJob({
    now,
    appUrl: appUrl(request),
    dryRun: params.get("dry") === "1",
    onlyEmail: (dev && params.get("email")) || undefined,
    force: kind && goalId ? { kind, goalId } : undefined,
  });
  return Response.json(result);
}
