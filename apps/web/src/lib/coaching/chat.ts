import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { costUsd, MODELS, supportsServerFallback } from "@/lib/ai/models";

export type Passage = { chunkId: string; text: string; title: string; type: string; timestampSec: number | null };
export type HistoryMessage = { role: "user" | "assistant"; content: string };

const ChatOutput = z.object({
  found: z.boolean().describe("True when the passages contain what is needed to answer"),
  answer: z.string().describe("The answer in plain language, with [n] markers after the claims each passage supports"),
  citations: z.array(z.number().int()).describe("Numbers of the passages the answer relies on"),
});

function formatTime(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

const SYSTEM =
  "You are GoalGist, a coach that answers questions about the learner's goal using only the passages from " +
  "sources they saved. Ground every claim in a passage and mark it with its number, like [2]. If the passages " +
  "do not contain the answer, set found to false and say briefly what is missing and what kind of source to save. " +
  "Be concise and practical, matched to their level. When they ask what to do next, give one or two concrete actions.";

/**
 * Answers one chat question from the goal's retrieved passages.
 * Uses Claude Opus 5.5 with server-side refusal fallback, or the cheaper fallback model after the daily allowance.
 */
export async function answerQuestion(input: {
  goalSummary: string;
  brief: string | null;
  passages: Passage[];
  history: HistoryMessage[];
  question: string;
  tier: "good" | "fallback";
}) {
  const passages = input.passages
    .map(
      (p, i) =>
        `[${i + 1}] ${p.type}: ${p.title}${p.timestampSec !== null ? ` (at ${formatTime(p.timestampSec)})` : ""}\n${p.text}`,
    )
    .join("\n\n");
  const context =
    `${input.goalSummary}\n\n` +
    (input.brief ? `Current goal brief:\n${input.brief}\n\n` : "") +
    `Passages from the learner's saved sources:\n\n${passages || "(no passages found)"}\n\nQuestion: ${input.question}`;

  const model = input.tier === "good" ? MODELS.chat : MODELS.chatFallback;
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model,
    max_tokens: 4000,
    // Chat is latency-sensitive and grounded in provided passages, so low effort is enough.
    output_config: {
      effort: (process.env.CLAUDE_CHAT_EFFORT as "low" | "medium" | "high" | undefined) ?? "low",
      format: betaZodOutputFormat(ChatOutput),
    },
    // Where the model supports it, a policy decline is retried on a fallback model inside the same call.
    ...(supportsServerFallback(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    system: SYSTEM,
    messages: [...input.history, { role: "user", content: context }],
  });

  return {
    model: response.model,
    costUsd: costUsd(response.model, response.usage),
    refused: response.stop_reason === "refusal",
    output: response.parsed_output,
  };
}
