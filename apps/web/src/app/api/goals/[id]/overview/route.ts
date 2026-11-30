import { after } from "next/server";
import { recordGoalOpen } from "@/lib/activity";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";
import { resolveCitations } from "@/lib/coaching/citations";
import { getUsageToday, LIMITS } from "@/lib/usage";

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Everything the side panel's coaching view needs for one goal: brief, next steps, recent chat, today's allowance. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);
  const { id: goalId } = await params;
  const { supabase, user } = auth;
  after(() => recordGoalOpen(supabase, user.id, goalId, "extension"));

  const [{ data: brief }, { data: steps }, { data: messages }, { data: sources }, usage] = await Promise.all([
    auth.supabase.from("briefs").select("content, updated_at").eq("goal_id", goalId).maybeSingle(),
    auth.supabase
      .from("next_steps")
      .select("id, text, source_ids, status, feedback, created_at")
      .eq("goal_id", goalId)
      .in("status", ["open", "done"])
      .order("created_at", { ascending: false })
      .limit(10),
    auth.supabase
      .from("messages")
      .select("id, role, content, cited_chunk_ids, created_at")
      .eq("goal_id", goalId)
      .order("created_at", { ascending: false })
      .limit(30),
    auth.supabase.from("sources").select("id, title, url, type").eq("goal_id", goalId),
    getUsageToday(auth.supabase, auth.user.id),
  ]);

  const citationMap = await resolveCitations(
    auth.supabase,
    (messages ?? []).flatMap((m) => m.cited_chunk_ids ?? []),
  );
  const sourceById = new Map((sources ?? []).map((s) => [s.id, s]));
  const limits = LIMITS[usage.tier];

  return json(request, {
    brief: brief ? { ...brief.content, updatedAt: brief.updated_at } : null,
    // Open steps first (oldest first, the order they were suggested), then the 3 most recently done.
    nextSteps: [
      ...(steps ?? []).filter((s) => s.status === "open").reverse(),
      ...(steps ?? []).filter((s) => s.status === "done").slice(0, 3),
    ].map((s) => ({ ...s, sources: (s.source_ids ?? []).map((id: string) => sourceById.get(id)).filter(Boolean) })),
    messages: (messages ?? [])
      .reverse()
      .map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        created_at: m.created_at,
        citations: (m.cited_chunk_ids ?? []).map((id: string) => citationMap.get(id)).filter(Boolean),
      })),
    sources: (sources ?? []).map((s) => ({ id: s.id, title: s.title })),
    allowance: {
      tier: usage.tier,
      goodMessagesLeft: Math.max(0, limits.goodMessages - usage.goodMessages),
      limitReached: usage.spendUsd >= limits.spendUsd,
    },
  });
}
