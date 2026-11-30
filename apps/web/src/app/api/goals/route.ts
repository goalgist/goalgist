import { after } from "next/server";
import { track } from "@/lib/analytics";
import { CreateGoalInput } from "@goalgist/shared";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";

const GOAL_COLUMNS = "id, name, description, level, hours_per_week, finish_line, stage, roadmap, created_at";

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Lists the signed-in user's goals, newest first. */
export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);

  const { data, error } = await auth.supabase
    .from("goals")
    .select(GOAL_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) return json(request, { error: "could_not_list_goals" }, 500);

  return json(request, { goals: data });
}

/** Creates a goal for the signed-in user. */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);

  const parsed = CreateGoalInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json(request, { error: "invalid_input", issues: parsed.error.issues }, 400);
  }

  const input = parsed.data;
  const { data, error } = await auth.supabase
    .from("goals")
    .insert({
      user_id: auth.user.id,
      name: input.name,
      description: input.description ?? null,
      level: input.level,
      hours_per_week: input.hoursPerWeek,
      finish_line: input.finishLine,
    })
    .select(GOAL_COLUMNS)
    .single();
  if (error) return json(request, { error: "could_not_create_goal" }, 500);

  const userId = auth.user.id;
  after(() => track(userId, "goal_created", { goal_id: data.id, level: input.level, surface: "extension" }));
  return json(request, { goal: data }, 201);
}
