import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

export type AuthedRequest = { supabase: SupabaseClient; user: User };

/**
 * Authenticates a request from the extension, which sends its Supabase access token
 * as "Authorization: Bearer <token>". The returned client acts as that user, so
 * row-level security applies to every query.
 */
export async function authenticate(request: Request): Promise<AuthedRequest | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  if (!token) return null;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}
