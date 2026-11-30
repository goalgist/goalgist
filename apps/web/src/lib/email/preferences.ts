import { track } from "@/lib/analytics";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Email links carry the user's email token instead of a session, so unsubscribing and pausing work
 * without signing in (and from a phone). These look the token up with the service role.
 */
export async function userForToken(token: string | null | undefined) {
  if (!token || !UUID.test(token)) return null;
  const { data } = await createAdminClient()
    .from("users")
    .select("id, email, email_opt_out")
    .eq("email_token", token)
    .maybeSingle();
  return data;
}

export async function setEmailOptOut(token: string, optOut: boolean): Promise<boolean> {
  const user = await userForToken(token);
  if (!user) return false;
  const { error } = await createAdminClient().from("users").update({ email_opt_out: optOut }).eq("id", user.id);
  if (error) return false;
  if (optOut) await track(user.id, "email_unsubscribed");
  return true;
}

export async function goalForToken(token: string | null | undefined, goalId: string | null | undefined) {
  const user = await userForToken(token);
  if (!user || !goalId || !UUID.test(goalId)) return null;
  const { data } = await createAdminClient()
    .from("goals")
    .select("id, name, paused_at")
    .eq("id", goalId)
    .eq("user_id", user.id)
    .maybeSingle();
  return data ? { ...data, userId: user.id } : null;
}

export async function setGoalPaused(token: string, goalId: string, paused: boolean): Promise<boolean> {
  const goal = await goalForToken(token, goalId);
  if (!goal) return false;
  const { error } = await createAdminClient()
    .from("goals")
    .update({ paused_at: paused ? new Date().toISOString() : null })
    .eq("id", goal.id);
  if (error) return false;
  await track(goal.userId, paused ? "goal_paused" : "goal_resumed", { goal_id: goal.id, via: "email" });
  return true;
}
