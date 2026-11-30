import type { Brief } from "@goalgist/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { track } from "@/lib/analytics";
import { formatTime, sourceHref } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderEmail, type EmailLinks, type GoalEmailData } from "./content";
import { planUserEmails, type EmailKind, type GoalActivity, type PlannedEmail, type SentEmail } from "./schedule";
import { sendEmail } from "./send";

const DAY = 24 * 60 * 60 * 1000;

type SourceRow = {
  id: string;
  goal_id: string;
  title: string;
  url: string;
  type: string;
  status: string;
  created_at: string;
  key_points: { point: string; timestampSec: number | null }[];
};
type StepRow = { goal_id: string; text: string; source_ids: string[]; status: string; created_at: string; done_at: string | null };
type GoalRow = {
  id: string;
  name: string;
  stage: string;
  created_at: string;
  paused_at: string | null;
  last_opened_at: string | null;
};

export type EmailJobOptions = {
  now: Date;
  appUrl: string;
  /** Plan and render, but send nothing and record nothing. */
  dryRun?: boolean;
  /** Development only: just this user, and optionally one email kind for one goal regardless of the schedule. */
  onlyEmail?: string;
  force?: { kind: EmailKind; goalId: string };
  /** Development only: deliver to this address instead of the user's own, to try an email in a real inbox. */
  sendTo?: string;
};

export type EmailJobResult = {
  users: number;
  emails: { userId: string; goalId: string; kind: EmailKind; subject: string; status: "sent" | "failed" | "dry-run"; error?: string }[];
};

/** Day of the week the digest goes out, in UTC (0 = Sunday, the plan's "Sunday evening"). */
function digestWeekday(): number {
  const day = Number(process.env.DIGEST_WEEKDAY ?? 0);
  return Number.isInteger(day) && day >= 0 && day <= 6 ? day : 0;
}

const date = (value: string | null) => (value ? new Date(value) : null);
const newest = (values: (string | null)[]) =>
  values.filter((v): v is string => !!v).sort().at(-1) ?? null;

/** The daily email run: decides who gets a digest, nudge or check-in today, then sends and logs each one. */
export async function runEmailJob(options: EmailJobOptions): Promise<EmailJobResult> {
  const db = createAdminClient();
  let users = db.from("users").select("id, email, email_token").eq("email_opt_out", false);
  if (options.onlyEmail) users = users.eq("email", options.onlyEmail);
  const { data: userRows, error } = await users;
  if (error) throw new Error(`Could not load users: ${error.message}`);

  const result: EmailJobResult = { users: userRows.length, emails: [] };
  for (const user of userRows) {
    try {
      await runForUser(db, user, options, result);
    } catch (e) {
      console.error(`[email] Skipped user ${user.id}:`, e instanceof Error ? e.message : e);
    }
  }
  return result;
}

async function runForUser(
  db: SupabaseClient,
  user: { id: string; email: string; email_token: string },
  options: EmailJobOptions,
  result: EmailJobResult,
) {
  const { now } = options;
  const [{ data: goals }, { data: sources }, { data: steps }, { data: emails }, { data: briefs }] = await Promise.all([
    db.from("goals").select("id, name, stage, created_at, paused_at, last_opened_at").eq("user_id", user.id),
    db
      .from("sources")
      .select("id, goal_id, title, url, type, status, created_at, key_points")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    db.from("next_steps").select("goal_id, text, source_ids, status, created_at, done_at").eq("user_id", user.id),
    db
      .from("emails")
      .select("goal_id, kind, sent_at, clicked_at")
      .eq("user_id", user.id)
      .eq("status", "sent")
      .gte("sent_at", new Date(now.getTime() - 60 * DAY).toISOString())
      .order("sent_at", { ascending: false }),
    db.from("briefs").select("goal_id, content").eq("user_id", user.id),
  ]);
  if (!goals || goals.length === 0) return;

  const sourcesOf = (goalId: string) => ((sources ?? []) as SourceRow[]).filter((s) => s.goal_id === goalId);
  const stepsOf = (goalId: string) => ((steps ?? []) as StepRow[]).filter((s) => s.goal_id === goalId);

  let planned: PlannedEmail[];
  if (options.force) {
    planned = [{ goalId: options.force.goalId, kind: options.force.kind, idleDays: 0 }];
  } else {
    const activity: GoalActivity[] = (goals as GoalRow[]).map((g) => ({
      goalId: g.id,
      createdAt: new Date(g.created_at),
      pausedAt: date(g.paused_at),
      lastOpenedAt: date(g.last_opened_at),
      lastSavedAt: date(newest(sourcesOf(g.id).map((s) => s.created_at))),
      lastStepDoneAt: date(newest(stepsOf(g.id).map((s) => s.done_at))),
      readySources: sourcesOf(g.id).filter((s) => s.status === "ready").length,
    }));
    const sent: SentEmail[] = (emails ?? []).map((e) => ({
      kind: e.kind,
      goalId: e.goal_id,
      sentAt: new Date(e.sent_at),
      clickedAt: date(e.clicked_at),
    }));
    planned = planUserEmails(activity, sent, now, digestWeekday());
  }

  for (const plan of planned) {
    const goal = (goals as GoalRow[]).find((g) => g.id === plan.goalId);
    if (!goal) continue;
    const brief = (briefs ?? []).find((b) => b.goal_id === goal.id)?.content as Brief | undefined;
    const data = goalEmailData(goal, sourcesOf(goal.id), stepsOf(goal.id), brief, plan.idleDays, now);

    const emailId = crypto.randomUUID();
    const links: EmailLinks = {
      goal: `${options.appUrl}/api/email/click/${emailId}?to=${encodeURIComponent(`/goals/${goal.id}`)}`,
      pause: `${options.appUrl}/email/pause?t=${user.email_token}&g=${goal.id}`,
      unsubscribe: `${options.appUrl}/email/unsubscribe?t=${user.email_token}`,
    };
    const email = renderEmail(plan.kind, data, links);
    const entry: EmailJobResult["emails"][number] = {
      userId: user.id,
      goalId: goal.id,
      kind: plan.kind,
      subject: email.subject,
      status: "dry-run",
    };
    result.emails.push(entry);
    if (options.dryRun) continue;

    let providerId: string | null = null;
    try {
      providerId = await sendEmail({
        to: options.sendTo ?? user.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
        headers: {
          // One-click unsubscribe (RFC 8058), which Gmail and Yahoo expect from senders.
          "List-Unsubscribe": `<${options.appUrl}/api/email/unsubscribe?t=${user.email_token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      entry.status = "sent";
    } catch (e) {
      entry.status = "failed";
      entry.error = e instanceof Error ? e.message : String(e);
    }
    const { error } = await db.from("emails").insert({
      id: emailId,
      user_id: user.id,
      goal_id: goal.id,
      kind: plan.kind,
      subject: email.subject,
      status: entry.status,
      provider_id: providerId,
      error: entry.error ?? null,
      sent_at: now.toISOString(),
    });
    if (error) console.error(`[email] Could not log email ${emailId}:`, error.message);
    if (entry.status === "sent") await track(user.id, "email_sent", { kind: plan.kind, goal_id: goal.id });
    // Resend's free plan allows 2 requests a second.
    if (process.env.RESEND_API_KEY) await new Promise((r) => setTimeout(r, 600));
  }
}

/** Picks what one goal's email shows. Rotates the insight and open question weekly so repeat digests differ. */
export function goalEmailData(
  goal: GoalRow,
  sources: SourceRow[],
  steps: StepRow[],
  brief: Brief | undefined,
  idleDays: number,
  now: Date,
): GoalEmailData {
  const weekAgo = now.getTime() - 7 * DAY;
  const week = Math.floor(now.getTime() / (7 * DAY));
  const sourceById = new Map(sources.map((s) => [s.id, s]));

  const open = steps.filter((s) => s.status === "open").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const firstSource = open[0] ? sourceById.get(open[0].source_ids[0] ?? "") : undefined;

  // Something saved more than a week ago that the user may not remember.
  const older = sources.filter((s) => s.status === "ready" && new Date(s.created_at).getTime() < weekAgo);
  const points = older.flatMap((s) => s.key_points.map((k) => ({ source: s, point: k })));
  const pick = points.length > 0 ? points[week % points.length] : null;

  const questions = brief?.openQuestions ?? [];

  return {
    goalName: goal.name,
    stage: goal.stage,
    idleDays,
    weekSaves: sources
      .filter((s) => s.status !== "failed" && new Date(s.created_at).getTime() >= weekAgo)
      // The same page saved twice counts once.
      .filter((s, i, all) => all.findIndex((o) => o.url === s.url) === i)
      .map((s) => ({ title: s.title || s.url, url: s.url })),
    weekStepsDone: steps.filter((s) => s.done_at && new Date(s.done_at).getTime() >= weekAgo).map((s) => s.text),
    nextStep: open[0]
      ? { text: open[0].text, source: firstSource ? { title: firstSource.title || firstSource.url, url: firstSource.url } : null }
      : null,
    insight: pick
      ? {
          text: pick.point.point,
          sourceTitle: pick.source.title || pick.source.url,
          href: sourceHref(pick.source.url, pick.source.type, pick.point.timestampSec),
          time: pick.source.type === "youtube" && pick.point.timestampSec !== null ? formatTime(pick.point.timestampSec) : null,
        }
      : null,
    openQuestion: questions.length > 0 ? questions[week % questions.length].text : null,
    lastSave: sources[0] ? { title: sources[0].title || sources[0].url, url: sources[0].url } : null,
  };
}
