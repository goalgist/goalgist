import { after } from "next/server";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";
import { refreshGist } from "@/lib/processing/refresh-gist";

export const maxDuration = 300;

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Fills in missing key points, the brief and next steps for one of the user's goals, in the background. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);
  const { id } = await params;

  // Row-level security limits this to the user's own goals.
  const { data: goal } = await auth.supabase.from("goals").select("id").eq("id", id).maybeSingle();
  if (!goal) return json(request, { error: "goal_not_found" }, 404);
  if (!process.env.ANTHROPIC_API_KEY) {
    return json(request, { error: "not_configured", message: "Coaching isn't set up on this server yet." }, 503);
  }

  after(async () => {
    const result = await refreshGist(id);
    console.log(`refreshGist ${id}: ${result.updated} saves updated, $${result.costUsd.toFixed(4)}`);
  });
  return json(request, { started: true }, 202);
}
