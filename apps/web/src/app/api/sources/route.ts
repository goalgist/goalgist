import { after } from "next/server";
import { track } from "@/lib/analytics";
import { SaveSourceInput } from "@goalgist/shared";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";
import { processSource } from "@/lib/processing/process-source";
import { getUsageToday, LIMITS, recordUsage } from "@/lib/usage";

// Processing runs after the response; give it the platform maximum (300 s on Vercel).
export const maxDuration = 300;

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Saves a page, selection or YouTube transcript to one of the user's goals, then processes it in the background. */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);

  const parsed = SaveSourceInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json(request, { error: "invalid_input", issues: parsed.error.issues }, 400);
  }
  const input = parsed.data;

  // Row-level security also enforces this; checking first gives a clear 404.
  const { data: goal } = await auth.supabase.from("goals").select("id").eq("id", input.goalId).maybeSingle();
  if (!goal) return json(request, { error: "goal_not_found" }, 404);

  const usage = await getUsageToday(auth.supabase, auth.user.id);
  if (usage.saves >= LIMITS[usage.tier].saves) {
    return json(
      request,
      { error: "daily_save_limit", message: `You've saved ${usage.saves} things today, the daily limit. Saving opens again tomorrow.` },
      429,
    );
  }

  const { data: source, error } = await auth.supabase
    .from("sources")
    .insert({
      goal_id: input.goalId,
      user_id: auth.user.id,
      type: input.type,
      url: input.url,
      title: input.title,
      note: input.note ?? null,
      raw_text: input.text,
    })
    .select("id, goal_id, type, url, title, status, created_at")
    .single();
  if (error || !source) return json(request, { error: "could_not_save" }, 500);

  await recordUsage(auth.user.id, { saves: 1 });
  after(() => processSource(source.id));
  const userId = auth.user.id;
  after(() => track(userId, "source_saved", { goal_id: source.goal_id, type: source.type, has_note: !!input.note }));

  return json(request, { source }, 201);
}
