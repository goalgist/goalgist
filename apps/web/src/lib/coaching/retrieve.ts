import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { costUsd, MODELS } from "@/lib/ai/models";
import { embedTexts } from "@/lib/processing/embed";
import type { Passage } from "./chat";
import { resolveCitations } from "./citations";

/**
 * How chat finds the passages to answer from.
 * - "fulltext" (default): Postgres full-text search for candidates, then Claude Haiku picks the ones that
 *   answer the question. Needs only the Anthropic key.
 * - "embeddings": vector search (Gemini or OpenAI embeddings, see lib/processing/embed.ts).
 */
export type SearchMode = "fulltext" | "embeddings";

export function searchMode(): SearchMode {
  return process.env.SEARCH_MODE?.toLowerCase() === "embeddings" ? "embeddings" : "fulltext";
}

const CANDIDATES = 24;
const KEEP = 8;

type Row = { id: string; text: string; timestamp_sec: number | null };

/** Finds up to 8 passages from one goal's saves for a question. Row-level security applies through `supabase`. */
export async function retrievePassages(
  supabase: SupabaseClient,
  goalId: string,
  question: string,
): Promise<{ passages: Passage[]; costUsd: number }> {
  if (searchMode() === "embeddings") {
    const [vector] = await embedTexts([question], "query");
    const { data, error } = await supabase.rpc("match_chunks", {
      p_goal_id: goalId,
      p_query: JSON.stringify(vector),
      p_count: KEEP,
    });
    if (error) throw error;
    return { passages: await withDetails(supabase, data ?? []), costUsd: 0 };
  }

  const { data, error } = await supabase.rpc("search_chunks", {
    p_goal_id: goalId,
    p_query: question,
    p_count: CANDIDATES,
  });
  if (error) throw error;

  // The same source saved twice gives identical passages; keep one of each.
  const seen = new Set<string>();
  const unique = (data as Row[] | null ?? []).filter((r) => {
    const key = r.text.slice(0, 200);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const candidates = await withDetails(supabase, unique);
  if (candidates.length <= KEEP) return { passages: candidates, costUsd: 0 };

  try {
    return await pickWithClaude(question, candidates);
  } catch (error) {
    console.error("retrieve: picking passages failed, using top matches", error);
    return { passages: candidates.slice(0, KEEP), costUsd: 0 };
  }
}

async function withDetails(supabase: SupabaseClient, rows: Row[]): Promise<Passage[]> {
  const details = await resolveCitations(
    supabase,
    rows.map((r) => r.id),
  );
  return rows.flatMap((r) => {
    const d = details.get(r.id);
    return d ? [{ chunkId: r.id, text: r.text, title: d.title, type: d.type, timestampSec: r.timestamp_sec }] : [];
  });
}

const Picked = z.object({
  passages: z.array(z.number().int()).describe(`Up to ${KEEP} passage numbers that help answer, best first`),
});

/** Full-text search matches words, not meaning; Haiku reads short excerpts and keeps the ones that answer. */
async function pickWithClaude(question: string, candidates: Passage[]) {
  const list = candidates.map((p, i) => `[${i + 1}] ${p.title}\n${p.text.slice(0, 600)}`).join("\n\n");
  const response = await new Anthropic().messages.parse({
    model: MODELS.processing,
    max_tokens: 300,
    output_config: { effort: "low", format: zodOutputFormat(Picked) },
    system:
      `Choose which numbered passages help answer the question. Return up to ${KEEP} numbers, most useful first. ` +
      "Prefer passages that answer directly; skip ones that only share words with the question.",
    messages: [{ role: "user", content: `Question: ${question}\n\nPassages:\n\n${list}` }],
  });
  const cost = costUsd(response.model, response.usage);
  const picked = [...new Set(response.parsed_output?.passages ?? [])]
    .slice(0, KEEP)
    .map((n) => candidates[n - 1])
    .filter((p): p is Passage => !!p);
  return { passages: picked.length ? picked : candidates.slice(0, KEEP), costUsd: cost };
}
