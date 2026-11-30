import type { SupabaseClient } from "@supabase/supabase-js";
import { track } from "@/lib/analytics";

const THIRTY_MINUTES = 30 * 60 * 1000;

/**
 * Records that the user looked at a goal (side panel or web page). Emails use it to tell an active goal from a
 * stalled one, and PostHog gets "goal_opened" for the north-star metric (goals reopened a week after the last save).
 * The side panel refreshes on every focus, so one event per 30 minutes is enough.
 */
export async function recordGoalOpen(
  supabase: SupabaseClient,
  userId: string,
  goalId: string,
  surface: "extension" | "web",
): Promise<void> {
  const { data: goal } = await supabase.from("goals").select("last_opened_at").eq("id", goalId).maybeSingle();
  if (!goal) return;
  const last = goal.last_opened_at ? new Date(goal.last_opened_at).getTime() : 0;
  if (Date.now() - last < THIRTY_MINUTES) return;

  const now = new Date();
  await supabase.from("goals").update({ last_opened_at: now.toISOString() }).eq("id", goalId);
  const { data: latest } = await supabase
    .from("sources")
    .select("created_at")
    .eq("goal_id", goalId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const daysSinceLastSave = latest ? Math.floor((now.getTime() - new Date(latest.created_at).getTime()) / 86_400_000) : null;
  await track(userId, "goal_opened", { goal_id: goalId, surface, days_since_last_save: daysSinceLastSave });
}
