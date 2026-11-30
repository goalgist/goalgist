import { after } from "next/server";
import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";
import { processSource } from "@/lib/processing/process-source";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Re-runs processing for one of the user's failed saves, using the text already stored. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);
  const { id } = await params;

  // Row-level security limits this to the user's own saves.
  const { data: source } = await auth.supabase.from("sources").select("id, status").eq("id", id).maybeSingle();
  if (!source) return json(request, { error: "not_found" }, 404);
  if (source.status !== "failed") return json(request, { error: "not_failed" }, 409);

  // Show it as waiting right away; it may queue behind other saves before processing starts.
  await createAdminClient().from("sources").update({ status: "queued", error: null }).eq("id", id);
  after(() => processSource(id));
  return json(request, { source: { id, status: "queued" } }, 202);
}
