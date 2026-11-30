import { createClient } from "@supabase/supabase-js";

/**
 * Service-role client for background work (processing saves). It bypasses row-level security,
 * so only use it on the server and always filter by the ids you were given.
 */
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
