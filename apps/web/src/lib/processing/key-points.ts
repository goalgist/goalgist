import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { costUsd, MODELS } from "@/lib/ai/models";

/** Keeps prompts under ~100K tokens, where Haiku 5.5's price steps up. */
const MAX_SOURCE_CHARS = 300_000;

export const KeyPoints = z.object({
  points: z
    .array(
      z.object({
        point: z.string().describe("One concrete, goal-relevant idea, decision or how-to, in one or two sentences"),
        timestampSec: z
          .number()
          .int()
          .nullable()
          .describe("For transcripts: seconds from the [m:ss] marker where this is said; otherwise null"),
      }),
    )
    .describe("Up to 8 points"),
});
export type KeyPoints = z.infer<typeof KeyPoints>;

type GoalContext = { name: string; finishLine: string; level: string };

/**
 * Pulls out the points from one saved source that matter for this goal (not a generic summary).
 * Returns null when no Claude key is configured or the model declines, so the save still succeeds.
 */
export async function extractKeyPoints(
  goal: GoalContext,
  source: { title: string; type: string; text: string },
): Promise<{ points: KeyPoints["points"]; costUsd: number } | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;

  const truncated = source.text.length > MAX_SOURCE_CHARS;
  const text = truncated ? source.text.slice(0, MAX_SOURCE_CHARS) : source.text;

  const client = new Anthropic();
  const response = await client.messages.parse({
    model: MODELS.processing,
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(KeyPoints) },
    system:
      "You help a learner make progress on a personal goal. From one source they saved, extract up to 8 points " +
      "that matter for their goal: concrete ideas, decisions, steps or warnings. Skip anything unrelated to the goal. " +
      "Use only what the source says. Each point states something from the source itself; never write a point " +
      "about the source, its relevance or what it lacks. If nothing in it is relevant, return an empty list.",
    messages: [
      {
        role: "user",
        content:
          `Goal: ${goal.name}\nFinish line: ${goal.finishLine}\nLevel: ${goal.level}\n\n` +
          `Source (${source.type}): ${source.title}\n` +
          (truncated ? `Note: this is the first ${MAX_SOURCE_CHARS.toLocaleString()} characters of a longer source.\n` : "") +
          `\n<source>\n${text}\n</source>`,
      },
    ],
  });

  const cost = costUsd(response.model, response.usage);
  if (response.stop_reason === "refusal" || !response.parsed_output) return { points: [], costUsd: cost };
  // Structured outputs don't enforce list lengths, so the limit is applied here.
  return { points: response.parsed_output.points.slice(0, 8), costUsd: cost };
}
