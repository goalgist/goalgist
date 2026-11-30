import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { costUsd, MODELS } from "@/lib/ai/models";
import { goalSummary, loadCoachingContext, renderSources } from "./context";

const MAX_OPEN = 3;

const StepsOutput = z.object({
  steps: z
    .array(
      z.object({
        text: z.string().describe("One concrete action the learner can finish in a sitting, starting with a verb"),
        sources: z.array(z.string()).describe("Labels of the sources that support this step, like S1"),
      }),
    )
    .describe(`Up to ${MAX_OPEN} steps`),
});

/**
 * Tops the goal up to 3 open next steps. Each step must cite at least one saved source (cite-or-drop).
 * Steps the learner finished, dismissed or rated down are passed in so new steps build on them.
 * Returns the cost in USD, or 0 when nothing was needed.
 */
export async function topUpNextSteps(db: SupabaseClient, goalId: string): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) return 0;

  const { data: existing } = await db
    .from("next_steps")
    .select("text, status, feedback, created_at")
    .eq("goal_id", goalId)
    .order("created_at", { ascending: false })
    .limit(30);
  const open = (existing ?? []).filter((s) => s.status === "open");
  const needed = MAX_OPEN - open.length;
  if (needed <= 0) return 0;

  const { goal, sources } = await loadCoachingContext(db, goalId);
  if (!goal || sources.length === 0) return 0;

  const history = (existing ?? [])
    .map((s) => `- [${s.status}${s.feedback === "down" ? ", not helpful" : s.feedback === "up" ? ", helpful" : ""}] ${s.text}`)
    .join("\n");
  const rendered = renderSources(sources);

  const response = await new Anthropic().messages.parse({
    model: MODELS.processing,
    max_tokens: 2000,
    output_config: { effort: "low", format: zodOutputFormat(StepsOutput) },
    system:
      "You coach a learner toward their goal's finish line. Suggest the next concrete actions, each small enough " +
      "to finish in one sitting given their weekly time, and each supported by the sources listed. Prefer building " +
      "over more reading. Don't repeat open or finished steps, and avoid the kind of step they marked not helpful.",
    messages: [
      {
        role: "user",
        content:
          `${goalSummary(goal)}\n\nSaved sources, newest first:\n\n${rendered.text}\n\n` +
          `Steps so far:\n${history || "(none yet)"}\n\nSuggest ${needed} new step${needed === 1 ? "" : "s"}.`,
      },
    ],
  });
  const cost = costUsd(response.model, response.usage);
  if (response.stop_reason === "refusal" || !response.parsed_output) return cost;

  const rows = response.parsed_output.steps
    .map((s) => ({
      goal_id: goalId,
      user_id: goal.user_id,
      text: s.text.trim(),
      source_ids: [...new Set(s.sources.map(rendered.idFor).filter((id): id is string => !!id))],
    }))
    .filter((s) => s.text && s.source_ids.length > 0)
    .slice(0, needed);
  if (rows.length) {
    const { error } = await db.from("next_steps").insert(rows);
    if (error) throw new Error(`Could not store next steps: ${error.message}`);
  }
  return cost;
}
