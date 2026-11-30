import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Brief } from "@goalgist/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { costUsd, MODELS } from "@/lib/ai/models";
import { goalSummary, loadCoachingContext, renderSources } from "./context";

const Item = z.object({
  text: z.string().describe("One short sentence"),
  sources: z.array(z.string()).describe("Labels of the sources this comes from, like S1"),
});
const BriefOutput = z.object({
  knowns: z.array(Item).describe("Up to 6 things the learner now knows that matter for the goal"),
  insights: z.array(Item).describe("Up to 5 non-obvious takeaways that change what they should do"),
  openQuestions: z.array(Item).describe("Up to 4 things the sources leave unresolved or disagree on"),
  decisions: z.array(Item).describe("Up to 4 choices the sources point to, such as a tool or approach"),
});

/**
 * Rewrites the goal's one-page brief from its saved sources and stores it.
 * Items that cite no known source are dropped. Returns the cost in USD, or 0 when skipped.
 */
export async function refreshBrief(db: SupabaseClient, goalId: string): Promise<number> {
  if (!process.env.ANTHROPIC_API_KEY) return 0;
  const { goal, sources } = await loadCoachingContext(db, goalId);
  if (!goal || sources.length === 0) return 0;

  const rendered = renderSources(sources);
  const response = await new Anthropic().messages.parse({
    model: MODELS.processing,
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(BriefOutput) },
    system:
      "You keep a one-page brief for a learner working toward a goal. Build it only from the sources listed, " +
      "and label every item with the sources it comes from. Write short, specific sentences in plain language, " +
      "matched to the learner's level and stage. Leave a section empty rather than pad it.",
    messages: [{ role: "user", content: `${goalSummary(goal)}\n\nSaved sources, newest first:\n\n${rendered.text}` }],
  });
  const cost = costUsd(response.model, response.usage);
  if (response.stop_reason === "refusal" || !response.parsed_output) return cost;

  // Structured outputs don't enforce list lengths, so the limits are applied here.
  const cite = (items: z.infer<typeof Item>[], max: number) =>
    items
      .map((i) => ({ text: i.text, sourceIds: [...new Set(i.sources.map(rendered.idFor).filter((id): id is string => !!id))] }))
      .filter((i) => i.sourceIds.length > 0)
      .slice(0, max);
  const out = response.parsed_output;
  const content: Brief = {
    knowns: cite(out.knowns, 6),
    insights: cite(out.insights, 5),
    openQuestions: cite(out.openQuestions, 4),
    decisions: cite(out.decisions, 4),
  };

  const { error } = await db
    .from("briefs")
    .upsert({ goal_id: goalId, user_id: goal.user_id, content, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Could not store brief: ${error.message}`);
  return cost;
}
