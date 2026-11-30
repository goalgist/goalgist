/**
 * Which emails to send, following the plan's re-engagement table:
 *
 * - Active this week          → weekly digest (on the digest day, at most one a week per goal)
 * - 3 days inactive mid-goal  → one short nudge with a single next step
 * - 14 days inactive          → one "pause or keep going?" check-in
 * - 3 emails ignored          → stop sending until the user comes back
 *
 * Pure functions with no imports, so they run under `node --test` without a build.
 */

export type EmailKind = "digest" | "nudge" | "checkin";

export type SentEmail = { kind: EmailKind; goalId: string | null; sentAt: Date; clickedAt: Date | null };

export type GoalActivity = {
  goalId: string;
  createdAt: Date;
  pausedAt: Date | null;
  lastOpenedAt: Date | null;
  lastSavedAt: Date | null;
  lastStepDoneAt: Date | null;
  readySources: number;
};

export type PlannedEmail = { goalId: string; kind: EmailKind; idleDays: number };

const DAY = 24 * 60 * 60 * 1000;
export const NUDGE_AFTER_DAYS = 3;
export const CHECKIN_AFTER_DAYS = 14;
export const IGNORED_LIMIT = 3;

function latest(...dates: (Date | null)[]): Date {
  return new Date(Math.max(...dates.filter((d): d is Date => d !== null).map((d) => d.getTime())));
}

/** The last time the user did anything with the goal: created it, opened it, saved to it or finished a step. */
export function lastActivity(goal: GoalActivity): Date {
  return latest(goal.createdAt, goal.lastOpenedAt, goal.lastSavedAt, goal.lastStepDoneAt);
}

/**
 * True when the user's last few emails all went unclicked and they haven't been back since the first of them,
 * so we stop emailing until they return. Emails are newest first.
 */
export function isIgnoringEmail(emails: SentEmail[], lastActive: Date): boolean {
  const recent = emails.slice(0, IGNORED_LIMIT);
  if (recent.length < IGNORED_LIMIT) return false;
  if (recent.some((e) => e.clickedAt !== null)) return false;
  const oldest = recent[recent.length - 1];
  return lastActive <= oldest.sentAt;
}

/** The one email (if any) this goal should get today. Goal emails are newest first. */
export function chooseEmail(
  goal: GoalActivity,
  goalEmails: SentEmail[],
  now: Date,
  digestWeekday: number,
): PlannedEmail | null {
  if (goal.pausedAt || goal.readySources === 0) return null;
  const active = lastActivity(goal);
  const idleDays = Math.floor((now.getTime() - active.getTime()) / DAY);
  const sentSinceActive = (kind: EmailKind) => goalEmails.some((e) => e.kind === kind && e.sentAt > active);

  if (now.getUTCDay() === digestWeekday && idleDays < 7) {
    const digestThisWeek = goalEmails.some((e) => e.kind === "digest" && now.getTime() - e.sentAt.getTime() < 6 * DAY);
    if (!digestThisWeek) return { goalId: goal.goalId, kind: "digest", idleDays };
  }
  if (idleDays >= CHECKIN_AFTER_DAYS) {
    return sentSinceActive("checkin") ? null : { goalId: goal.goalId, kind: "checkin", idleDays };
  }
  if (idleDays >= NUDGE_AFTER_DAYS && !sentSinceActive("nudge")) {
    return { goalId: goal.goalId, kind: "nudge", idleDays };
  }
  return null;
}

/**
 * Today's emails for one user. Every active goal can get its digest, but nudges and check-ins are limited to
 * one a day per user (for the most recently active goal), and never on a day the user also gets a digest.
 */
export function planUserEmails(
  goals: GoalActivity[],
  emails: SentEmail[],
  now: Date,
  digestWeekday: number,
): PlannedEmail[] {
  if (goals.length === 0) return [];
  const lastActive = latest(...goals.map(lastActivity));
  if (isIgnoringEmail(emails, lastActive)) return [];

  const sentToday = emails.some((e) => now.getTime() - e.sentAt.getTime() < 20 * 60 * 60 * 1000);
  const byRecent = [...goals].sort((a, b) => lastActivity(b).getTime() - lastActivity(a).getTime());
  const choices = byRecent
    .map((g) => chooseEmail(g, emails.filter((e) => e.goalId === g.goalId), now, digestWeekday))
    .filter((c): c is PlannedEmail => c !== null);

  const digests = choices.filter((c) => c.kind === "digest");
  if (digests.length > 0) return digests;
  if (sentToday) return [];
  return choices.slice(0, 1);
}
