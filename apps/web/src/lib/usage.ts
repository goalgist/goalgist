import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export type Tier = "free" | "pro";

/**
 * Optional ceiling on AI spend per account per day, applied on top of each tier's cap.
 * Useful in development (for example DAILY_SPEND_CAP_USD=0.10) to keep testing cheap.
 */
const SPEND_CEILING = Number(process.env.DAILY_SPEND_CAP_USD) > 0 ? Number(process.env.DAILY_SPEND_CAP_USD) : Infinity;

/** Daily limits per tier (from the product plan). Pro's message cap is a hidden fair-use limit. */
export const LIMITS: Record<Tier, { goodMessages: number; saves: number; spendUsd: number }> = {
  free: { goodMessages: 15, saves: 10, spendUsd: Math.min(0.25, SPEND_CEILING) },
  pro: { goodMessages: 200, saves: 500, spendUsd: Math.min(3, SPEND_CEILING) },
};

export type UsageToday = {
  tier: Tier;
  goodMessages: number;
  fallbackMessages: number;
  saves: number;
  spendUsd: number;
};

/** Reads the signed-in user's tier and today's counters (row-level security limits this to their own rows). */
export async function getUsageToday(supabase: SupabaseClient, userId: string): Promise<UsageToday> {
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: user }, { data: usage }] = await Promise.all([
    supabase.from("users").select("tier").eq("id", userId).maybeSingle(),
    supabase
      .from("usage")
      .select("good_model_msgs, fallback_msgs, saves, spend_usd")
      .eq("user_id", userId)
      .eq("date", today)
      .maybeSingle(),
  ]);
  return {
    tier: user?.tier === "pro" ? "pro" : "free",
    goodMessages: usage?.good_model_msgs ?? 0,
    fallbackMessages: usage?.fallback_msgs ?? 0,
    saves: usage?.saves ?? 0,
    spendUsd: Number(usage?.spend_usd ?? 0),
  };
}

/** Adds to today's counters. Uses the service role, since users cannot write their own usage. */
export async function recordUsage(
  userId: string,
  delta: { goodMessages?: number; fallbackMessages?: number; saves?: number; spendUsd?: number },
): Promise<void> {
  const { error } = await createAdminClient().rpc("add_usage", {
    p_user: userId,
    p_good_msgs: delta.goodMessages ?? 0,
    p_fallback_msgs: delta.fallbackMessages ?? 0,
    p_saves: delta.saves ?? 0,
    p_spend_usd: delta.spendUsd ?? 0,
  });
  if (error) console.error("recordUsage failed", userId, error);
}
