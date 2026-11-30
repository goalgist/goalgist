import { authenticate } from "@/lib/api/auth";
import { json, preflight } from "@/lib/api/cors";

export function OPTIONS(request: Request) {
  return preflight(request);
}

/** Lists the sources saved to one goal, newest first, with their processing status and key points. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticate(request);
  if (!auth) return json(request, { error: "unauthorized" }, 401);
  const { id } = await params;

  const { data, error } = await auth.supabase
    .from("sources")
    .select("id, type, url, title, note, status, error, key_points, created_at, processed_at")
    .eq("goal_id", id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return json(request, { error: "could_not_list_sources" }, 500);

  return json(request, { sources: data });
}
