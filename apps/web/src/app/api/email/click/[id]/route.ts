import { after } from "next/server";
import { track } from "@/lib/analytics";
import { appUrl } from "@/lib/email/app-url";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Links in emails go through here so we know the email worked, then on to a page of this app (never elsewhere). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const to = new URL(request.url).searchParams.get("to") ?? "/goals";
  // Only paths on this site: "//evil.example" or "/\evil.example" would leave it.
  const path = /^\/(?![/\\])/.test(to) ? to : "/goals";

  if (UUID.test(id)) {
    const { data } = await createAdminClient()
      .from("emails")
      .update({ clicked_at: new Date().toISOString() })
      .eq("id", id)
      .is("clicked_at", null)
      .select("user_id, kind, goal_id")
      .maybeSingle();
    if (data) after(() => track(data.user_id, "email_clicked", { kind: data.kind, goal_id: data.goal_id }));
  }
  return Response.redirect(`${appUrl(request)}${path}`, 303);
}
