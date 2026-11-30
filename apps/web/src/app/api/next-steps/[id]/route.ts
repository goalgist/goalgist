import { after } from "next/server";
import { track } from "@/lib/analytics";
import { z } from "zod";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";
import { topUpNextSteps } from "@/lib/coaching/next-steps";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordUsage } from "@/lib/usage";

const UpdateStep = z
  .object({
    status: z.enum(["open", "done", "dismissed"]).optional(),
    feedback: z.enum(["up", "down"]).nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.feedback !== undefined, { message: "Nothing to update" });

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Ticks off, dismisses or rates a next step. Finishing or dismissing one tops the goal back up to 3. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);
  const { id } = await params;

  const parsed = UpdateStep.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(request, { error: "invalid_input" }, 400);

  const { data: step, error } = await auth.supabase
    .from("next_steps")
    .update(parsed.data)
    .eq("id", id)
    .select("id, goal_id, text, status, feedback")
    .maybeSingle();
  if (error) return json(request, { error: "could_not_update" }, 500);
  if (!step) return json(request, { error: "not_found" }, 404);
  const actor = auth.user.id;
  after(() =>
    track(actor, "next_step_updated", {
      goal_id: step.goal_id,
      status: parsed.data.status ?? null,
      feedback: parsed.data.feedback ?? null,
      surface: "extension",
    }),
  );

  if (parsed.data.status === "done" || parsed.data.status === "dismissed") {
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
  return json(request, { step });
}
