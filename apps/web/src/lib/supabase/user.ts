import { redirect } from "next/navigation";
import { createClient } from "./server";

/** The signed-in user and a client scoped to them, or a redirect to sign-in that returns to `path`. */
export async function requireUser(path: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(path)}`);
  return { supabase, user: data.user };
}
