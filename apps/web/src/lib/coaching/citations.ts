import type { SupabaseClient } from "@supabase/supabase-js";

export type Citation = {
  chunkId: string;
  sourceId: string;
  title: string;
  url: string;
  type: string;
  timestampSec: number | null;
};

/** Turns stored chunk ids into citations the side panel can link to (title, URL, video timestamp). */
export async function resolveCitations(db: SupabaseClient, chunkIds: string[]): Promise<Map<string, Citation>> {
  const map = new Map<string, Citation>();
  if (chunkIds.length === 0) return map;
  const { data } = await db
    .from("chunks")
    .select("id, timestamp_sec, sources(id, title, url, type)")
    .in("id", [...new Set(chunkIds)]);
  for (const row of data ?? []) {
    const source = Array.isArray(row.sources) ? row.sources[0] : row.sources;
    if (!source) continue;
    map.set(row.id, {
      chunkId: row.id,
      sourceId: source.id,
      title: source.title,
      url: source.url,
      type: source.type,
      timestampSec: row.timestamp_sec,
    });
  }
  return map;
}
