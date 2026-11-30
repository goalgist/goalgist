/**
 * Which Claude model does what. Each can be overridden in the environment.
 * - Chat on the "good model": Claude Opus 5.5.
 * - Chat after the free daily allowance, and all background work (key points, brief, next steps):
 *   the plan's cheaper model, Claude Haiku 5.5.
 */
export const MODELS = {
  chat: process.env.CLAUDE_CHAT_MODEL ?? "claude-opus-5-5",
  chatFallback: process.env.CLAUDE_FALLBACK_MODEL ?? "claude-haiku-5-5",
  processing: process.env.CLAUDE_PROCESSING_MODEL ?? "claude-haiku-5-5",
} as const;

/**
 * Server-side refusal fallback ("fallbacks": "default") exists only on some models.
 * Haiku 5.5 has none, so a cheaper chat model must not send it.
 */
export function supportsServerFallback(model: string): boolean {
  return /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5)/.test(model);
}

/** USD per million tokens (input, output). Haiku 5.5 is priced for prompts up to 100K tokens. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
/** Unknown models (for example a server-side fallback) are costed at a conservative Opus-tier price. */
const UNKNOWN_PRICE: [number, number] = [5, 25];

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

export function costUsd(model: string, usage: TokenUsage): number {
  const [inPrice, outPrice] = PRICES[model] ?? UNKNOWN_PRICE;
  const input =
    usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (input * inPrice + usage.output_tokens * outPrice) / 1_000_000;
}
