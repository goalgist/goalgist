import OpenAI from "openai";

/**
 * Embeddings for saved chunks and chat questions. Every model here outputs 1,536 numbers,
 * matching chunks.embedding. Vectors from different models can't be compared, so after switching
 * provider, saves made with the old one must be re-processed.
 *
 * Provider: EMBEDDINGS_PROVIDER=openai|gemini, or automatic (Gemini when GEMINI_API_KEY is set).
 */
export type EmbeddingPurpose = "document" | "query";

const DIMENSIONS = 1536;
const BATCH = 100;

export function embeddingProvider(): "openai" | "gemini" {
  const chosen = process.env.EMBEDDINGS_PROVIDER?.toLowerCase();
  if (chosen === "openai" || chosen === "gemini") return chosen;
  return process.env.GEMINI_API_KEY ? "gemini" : "openai";
}

/** Embeds texts in batches. Returns one 1,536-number vector per input, in order. */
export async function embedTexts(texts: string[], purpose: EmbeddingPurpose = "document"): Promise<number[][]> {
  return embeddingProvider() === "gemini" ? embedWithGemini(texts, purpose) : embedWithOpenAI(texts);
}

async function embedWithOpenAI(texts: string[]): Promise<number[][]> {
  if (!process.env.OPENAI_API_KEY) throw new Error("No embeddings key: set GEMINI_API_KEY or OPENAI_API_KEY");
  const client = new OpenAI();
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const res = await client.embeddings.create({ model: "text-embedding-3-small", input: texts.slice(i, i + BATCH) });
    vectors.push(...res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding));
  }
  return vectors;
}

const GEMINI_MODEL = "gemini-embedding-001";

/** Gemini returns unnormalised vectors when asked for fewer than its full 3,072 dimensions; normalise to unit length. */
function normalise(v: number[]): number[] {
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}

async function embedWithGemini(texts: string[], purpose: EmbeddingPurpose): Promise<number[][]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const base = process.env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta";
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const res = await fetch(`${base}/models/${GEMINI_MODEL}:batchEmbedContents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        requests: texts.slice(i, i + BATCH).map((text) => ({
          model: `models/${GEMINI_MODEL}`,
          content: { parts: [{ text }] },
          taskType: purpose === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
          outputDimensionality: DIMENSIONS,
        })),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Gemini embeddings failed (${res.status}): ${detail.slice(0, 200)}`);
    }
    const body = (await res.json()) as { embeddings?: { values: number[] }[] };
    if (!body.embeddings || body.embeddings.length !== Math.min(BATCH, texts.length - i)) {
      throw new Error("Gemini embeddings returned an unexpected number of vectors");
    }
    vectors.push(...body.embeddings.map((e) => normalise(e.values)));
  }
  return vectors;
}
