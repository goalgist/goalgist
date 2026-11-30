import OpenAI from "openai";

export const EMBEDDING_MODEL = "text-embedding-3-small"; // 1,536 dimensions, matches chunks.embedding
const BATCH = 100;

/** Embeds texts in batches. Returns one 1,536-number vector per input, in order. */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
  const client = new OpenAI();
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const res = await client.embeddings.create({ model: EMBEDDING_MODEL, input: texts.slice(i, i + BATCH) });
    vectors.push(...res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding));
  }
  return vectors;
}
