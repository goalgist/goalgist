import { refreshBrief } from "@/lib/coaching/brief";
import { topUpNextSteps } from "@/lib/coaching/next-steps";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordUsage } from "@/lib/usage";
import { extractKeyPoints } from "./key-points";

/**
 * Fills in what's missing for a goal without re-embedding anything: key points for ready saves that
 * have none (for example saves made before a Claude key was set), then the brief and next steps.
 * Runs the saves one at a time. Returns how many saves got key points and the total cost in USD.
 */
export async function refreshGist(goalId: string): Promise<{ updated: number; costUsd: number }> {
  if (!process.env.ANTHROPIC_API_KEY) return { updated: 0, costUsd: 0 };
  const db = createAdminClient();

  const { data: goal } = await db.from("goals").select("id, user_id, name, finish_line, level").eq("id", goalId).single();
  if (!goal) return { updated: 0, costUsd: 0 };

  const { data: sources } = await db
    .from("sources")
    .select("id, type, title, raw_text, key_points")
    .eq("goal_id", goalId)
    .eq("status", "ready")
    .order("created_at", { ascending: true });

  let updated = 0;
  let cost = 0;
  for (const s of sources ?? []) {
    if (Array.isArray(s.key_points) && s.key_points.length > 0) continue;
    try {
      const extracted = await extractKeyPoints(
        { name: goal.name, finishLine: goal.finish_line, level: goal.level },
        { title: s.title, type: s.type, text: s.raw_text },
      );
      if (!extracted) continue;
      cost += extracted.costUsd;
      await db.from("sources").update({ key_points: extracted.points }).eq("id", s.id);
      updated += 1;
    } catch (error) {
      console.error("refreshGist: key points failed", s.id, error);
    }
  }

  try {
    cost += await refreshBrief(db, goalId);
    cost += await topUpNextSteps(db, goalId);
  } catch (error) {
    console.error("refreshGist: coaching failed", goalId, error);
  }
  if (cost > 0) await recordUsage(goal.user_id, { spendUsd: cost });
  return { updated, costUsd: cost };
}
