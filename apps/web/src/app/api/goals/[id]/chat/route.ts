import { z } from "zod";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";
import { answerQuestion, type Passage } from "@/lib/coaching/chat";
import { resolveCitations } from "@/lib/coaching/citations";
import { goalSummary, type GoalRow } from "@/lib/coaching/context";
import { EmbeddingRateLimitError, embedTexts } from "@/lib/processing/embed";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUsageToday, LIMITS, recordUsage } from "@/lib/usage";

export const maxDuration = 120;

const ChatInput = z.object({ message: z.string().trim().min(1).max(4000) });

const NOT_FOUND =
  "I couldn't find that in what you've saved for this goal. Save a video or article that covers it, then ask again.";

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Answers a question about one goal from its saved sources, with citations. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);
  const { id: goalId } = await params;

  const parsed = ChatInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(request, { error: "invalid_input" }, 400);
  const question = parsed.data.message;

  const { data: goal } = await auth.supabase
    .from("goals")
    .select("id, user_id, name, description, level, hours_per_week, finish_line, stage")
    .eq("id", goalId)
    .maybeSingle();
  if (!goal) return json(request, { error: "goal_not_found" }, 404);

  // Limits: past the spend cap, chat stops for the day; past the good-model allowance, it continues on the cheaper model.
  const usage = await getUsageToday(auth.supabase, auth.user.id);
  const limits = LIMITS[usage.tier];
  if (usage.spendUsd >= limits.spendUsd) {
    return json(request, { error: "daily_limit", message: "You've reached today's chat limit. It resets tomorrow." }, 429);
  }
  const tier = usage.goodMessages < limits.goodMessages ? "good" : "fallback";

  const admin = createAdminClient();
  const now = Date.now();
  const store = (role: "user" | "assistant", content: string, chunkIds: string[] = [], at = new Date().toISOString()) =>
    admin
      .from("messages")
      .insert({
        goal_id: goalId,
        user_id: auth.user.id,
        role,
        content,
        cited_chunk_ids: chunkIds,
        model_tier: role === "assistant" ? tier : null,
        created_at: at,
      })
      .select("id, role, content, created_at")
      .single();

  // Retrieve the goal's closest passages (row-level security applies through the user's client).
  let passages: Passage[] = [];
  try {
    const [vector] = await embedTexts([question], "query");
    const { data: matches, error } = await auth.supabase.rpc("match_chunks", {
      p_goal_id: goalId,
      p_query: JSON.stringify(vector),
      p_count: 8,
    });
    if (error) throw error;
    const details = await resolveCitations(
      auth.supabase,
      (matches ?? []).map((m: { id: string }) => m.id),
    );
    passages = (matches ?? []).flatMap((m: { id: string; text: string; timestamp_sec: number | null }) => {
      const d = details.get(m.id);
      return d ? [{ chunkId: m.id, text: m.text, title: d.title, type: d.type, timestampSec: m.timestamp_sec }] : [];
    });
  } catch (error) {
    console.error("chat: retrieval failed", error);
    const message =
      error instanceof EmbeddingRateLimitError
        ? "Search is busy: the embeddings service's rate limit was reached. Try again in a minute."
        : "Searching your saves failed. Try again in a moment.";
    return json(request, { error: "retrieval_failed", message }, 503);
  }

  const { data: userMessage } = await store("user", question, [], new Date(now).toISOString());

  // Nothing saved yet: no model call needed.
  if (passages.length === 0) {
    const { data: reply } = await store("assistant", NOT_FOUND, [], new Date(now + 1).toISOString());
    return json(request, { userMessage, message: { ...reply, citations: [] }, tier });
  }

  const [{ data: history }, { data: brief }] = await Promise.all([
    auth.supabase
      .from("messages")
      .select("role, content")
      .eq("goal_id", goalId)
      .lt("created_at", new Date(now).toISOString())
      .order("created_at", { ascending: false })
      .limit(6),
    auth.supabase.from("briefs").select("content").eq("goal_id", goalId).maybeSingle(),
  ]);

  let result;
  try {
    result = await answerQuestion({
      goalSummary: goalSummary(goal as GoalRow),
      brief: brief ? JSON.stringify(brief.content) : null,
      passages,
      history: (history ?? []).reverse().map((m) => ({ role: m.role, content: m.content })),
      question,
      tier,
    });
  } catch (error) {
    console.error("chat: model call failed", error);
    return json(request, { error: "chat_failed", message: "The answer couldn't be generated. Try again in a moment." }, 502);
  }

  await recordUsage(auth.user.id, {
    goodMessages: tier === "good" ? 1 : 0,
    fallbackMessages: tier === "fallback" ? 1 : 0,
    spendUsd: result.costUsd,
  });

  // Cite-or-drop: an answer that relies on no passage is replaced with an honest "not found".
  const citedNumbers = [...new Set(result.output?.citations ?? [])].filter((n) => passages[n - 1]);
  const grounded = !result.refused && !!result.output?.found && citedNumbers.length > 0;
  let answer: string;
  if (result.refused || !result.output) {
    answer = "I can't help with that one. Ask something about your goal and what you've saved.";
  } else if (grounded) {
    // Renumber [n] markers to the order citations are stored in, so [1] is always the first citation.
    const order = new Map(citedNumbers.map((n, i) => [n, i + 1]));
    answer = result.output.answer
      .replace(/\[(\d+)\]/g, (_, n: string) => (order.has(Number(n)) ? `[${order.get(Number(n))}]` : ""))
      .replace(/ +([.,;:])/g, "$1");
  } else {
    answer = result.output.found ? NOT_FOUND : result.output.answer;
  }
  const chunkIds = grounded ? citedNumbers.map((n) => passages[n - 1]!.chunkId) : [];

  const { data: reply } = await store("assistant", answer, chunkIds, new Date(Date.now()).toISOString());
  const citationMap = await resolveCitations(auth.supabase, chunkIds);

  return json(request, {
    userMessage,
    message: { ...reply, citations: chunkIds.map((id) => citationMap.get(id)).filter(Boolean) },
    tier,
    goodMessagesLeft: Math.max(0, limits.goodMessages - usage.goodMessages - (tier === "good" ? 1 : 0)),
  });
}
