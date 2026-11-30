"use server";

import { redirect } from "next/navigation";
import { setEmailOptOut, setGoalPaused } from "@/lib/email/preferences";

export async function unsubscribe(form: FormData) {
  const token = String(form.get("t") ?? "");
  const resubscribe = form.get("resubscribe") === "1";
  const ok = await setEmailOptOut(token, !resubscribe);
  redirect(`/email/unsubscribe?t=${encodeURIComponent(token)}&done=${ok ? (resubscribe ? "resubscribed" : "unsubscribed") : "error"}`);
}

export async function pauseGoal(form: FormData) {
  const token = String(form.get("t") ?? "");
  const goalId = String(form.get("g") ?? "");
  const resume = form.get("resume") === "1";
  const ok = await setGoalPaused(token, goalId, !resume);
  redirect(
    `/email/pause?t=${encodeURIComponent(token)}&g=${encodeURIComponent(goalId)}&done=${ok ? (resume ? "resumed" : "paused") : "error"}`,
  );
}
