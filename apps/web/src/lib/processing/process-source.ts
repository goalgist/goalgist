import { track } from "@/lib/analytics";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunkText, chunkTranscript } from "./chunk";
import { embedTexts } from "./embed";
import { refreshBrief } from "@/lib/coaching/brief";
import { searchMode } from "@/lib/coaching/retrieve";
import { topUpNextSteps } from "@/lib/coaching/next-steps";
import { recordUsage } from "@/lib/usage";
import { extractKeyPoints } from "./key-points";

/**
 * Saves are processed one at a time per server instance, so several large saves don't compete for
 * the embeddings provider's per-minute quota (Gemini's free tier is small). Each waits for the previous one.
 */
let queue: Promise<void> = Promise.resolve();

export function processSource(sourceId: string): Promise<void> {
  const run = queue.then(() => processSourceNow(sourceId));
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Turns a saved source into searchable chunks: split, embed, store, then extract goal-relevant key points.
 * Status moves queued -> processing -> ready (or failed, with the reason in sources.error).
 * Runs after the save response is sent; safe to re-run, since it replaces the source's chunks.
 */
async function processSourceNow(sourceId: string): Promise<void> {
  const db = createAdminClient();

  const { data: source, error: loadError } = await db
    .from("sources")
    .select("id, goal_id, user_id, type, title, raw_text, goals(name, finish_line, level)")
    .eq("id", sourceId)
    .single();
  if (loadError || !source) {
    console.error("processSource: source not found", sourceId, loadError);
    return;
  }

  await db.from("sources").update({ status: "processing", error: null }).eq("id", sourceId);

  try {
    const chunks = source.type === "youtube" ? chunkTranscript(source.raw_text) : chunkText(source.raw_text);
    if (chunks.length === 0) throw new Error("No text to process");

    // Full-text search (the default) needs no embeddings; vector search is optional (SEARCH_MODE=embeddings).
    const vectors = searchMode() === "embeddings" ? await embedTexts(chunks.map((c) => c.text)) : null;

    await db.from("chunks").delete().eq("source_id", sourceId);
    const { error: insertError } = await db.from("chunks").insert(
      chunks.map((c, i) => ({
        source_id: sourceId,
        goal_id: source.goal_id,
        user_id: source.user_id,
        text: c.text,
        timestamp_sec: c.timestampSec,
        embedding: vectors ? JSON.stringify(vectors[i]) : null,
      })),
    );
    if (insertError) throw new Error(`Could not store chunks: ${insertError.message}`);

    // Key points are helpful but not required: a failure here still leaves the source searchable.
    const goal = Array.isArray(source.goals) ? source.goals[0] : source.goals;
    let keyPoints: unknown[] = [];
    let spend = 0;
    try {
      const extracted =
        goal &&
        (await extractKeyPoints(
          { name: goal.name, finishLine: goal.finish_line, level: goal.level },
          { title: source.title, type: source.type, text: source.raw_text },
        ));
      if (extracted) {
        keyPoints = extracted.points;
        spend += extracted.costUsd;
      }
    } catch (error) {
      console.error("processSource: key points failed", sourceId, error);
    }

    await db
      .from("sources")
      .update({ status: "ready", key_points: keyPoints, processed_at: new Date().toISOString() })
      .eq("id", sourceId);

    // Coaching builds on every ready source, so it runs after this one is marked ready.
    try {
      spend += await refreshBrief(db, source.goal_id);
      spend += await topUpNextSteps(db, source.goal_id);
    } catch (error) {
      console.error("processSource: coaching failed", sourceId, error);
    }
    if (spend > 0) await recordUsage(source.user_id, { spendUsd: spend });
    await track(source.user_id, "source_processed", {
      goal_id: source.goal_id,
      type: source.type,
      status: "ready",
      key_points: keyPoints.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Processing failed";
    console.error("processSource failed", sourceId, error);
    await db.from("sources").update({ status: "failed", error: message.slice(0, 500) }).eq("id", sourceId);
    await track(source.user_id, "source_processed", { goal_id: source.goal_id, type: source.type, status: "failed" });
  }
}
