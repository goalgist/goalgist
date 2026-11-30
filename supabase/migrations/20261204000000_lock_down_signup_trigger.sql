-- The sign-up trigger function runs with owner rights (security definer). It's only meant to run from the
-- auth.users trigger, so nobody needs to call it through the API. (Supabase's security advisor flags it.)
revoke execute on function public.handle_new_user() from public, anon, authenticated;
