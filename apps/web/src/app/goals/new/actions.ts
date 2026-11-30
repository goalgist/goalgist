"use server";

import { CreateGoalInput } from "@goalgist/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/server";

export type NewGoalState = { error?: string; values?: Record<string, string> };

export async function createGoal(_prev: NewGoalState, form: FormData): Promise<NewGoalState> {
  const values = Object.fromEntries(["name", "finishLine", "level", "hoursPerWeek", "description"].map((k) => [k, String(form.get(k) ?? "")]));
  const parsed = CreateGoalInput.safeParse({
    name: values.name.trim(),
    finishLine: values.finishLine.trim(),
    level: values.level,
    hoursPerWeek: Number(values.hoursPerWeek),
    description: values.description.trim() || undefined,
  });
  if (!parsed.success) return { error: "Fill in the name and finish line. Hours a week must be between 1 and 80.", values };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/goals/new");

  const input = parsed.data;
  const { data: goal, error } = await supabase
    .from("goals")
    .insert({
      user_id: auth.user.id,
      name: input.name,
      description: input.description ?? null,
      level: input.level,
      hours_per_week: input.hoursPerWeek,
      finish_line: input.finishLine,
    })
    .select("id")
    .single();
  if (error || !goal) return { error: "The goal couldn’t be created. Try again.", values };
  // The sidebar lives in the /goals layout, which persists across pages; refresh it so the new goal shows.
  const userId = auth.user.id;
  after(() => track(userId, "goal_created", { goal_id: goal.id, level: input.level, surface: "web" }));
  revalidatePath("/goals", "layout");
  redirect(`/goals/${goal.id}`);
}
