"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { track } from "@/lib/analytics";
import { topUpNextSteps } from "@/lib/coaching/next-steps";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { recordUsage } from "@/lib/usage";

/** Ticks off, reopens, skips or rates a next step. Row-level security limits this to the user's own steps. */
export async function updateStep(form: FormData) {
  const id = String(form.get("id") ?? "");
  const status = form.get("status");
  const feedback = form.get("feedback");

  const patch: { status?: string; feedback?: string | null } = {};
  if (status === "open" || status === "done" || status === "dismissed") patch.status = status;
  if (feedback === "up" || feedback === "down") patch.feedback = feedback;
  if (feedback === "none") patch.feedback = null;
  if (!id || Object.keys(patch).length === 0) return;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { data: step } = await supabase.from("next_steps").update(patch).eq("id", id).select("goal_id").maybeSingle();

  if (step) {
    const actor = auth.user.id;
    after(() =>
      track(actor, "next_step_updated", {
        goal_id: step.goal_id,
        status: patch.status ?? null,
        feedback: patch.feedback ?? null,
        surface: "web",
      }),
    );
  }
  if (step && (patch.status === "done" || patch.status === "dismissed")) {
    const userId = auth.user.id;
    after(async () => {
      try {
        const cost = await topUpNextSteps(createAdminClient(), step.goal_id);
        if (cost > 0) await recordUsage(userId, { spendUsd: cost });
      } catch (e) {
        console.error("next steps top-up failed", e);
      }
    });
  }
  // Refresh the page and the sidebar, whose step counts change too.
  revalidatePath("/goals", "layout");
}

/** Pauses or resumes a goal. A paused goal gets no digest, nudge or check-in emails. */
export async function setPaused(form: FormData) {
  const id = String(form.get("id") ?? "");
  const paused = form.get("paused") === "1";
  if (!id) return;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { data: goal } = await supabase
    .from("goals")
    .update({ paused_at: paused ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (goal) {
    const userId = auth.user.id;
    after(() => track(userId, paused ? "goal_paused" : "goal_resumed", { goal_id: id, via: "web" }));
  }
  revalidatePath(`/goals/${id}`);
}
