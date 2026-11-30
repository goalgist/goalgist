-- Phase 2: source processing status, and tighter ownership checks.

alter table public.sources
  add column error text,
  add column processed_at timestamptz;

-- A source may only be saved to a goal the same user owns. The first policy only checked user_id,
-- which let a user attach a source to someone else's goal id.
drop policy "own sources" on public.sources;

create policy "read own sources" on public.sources
  for select using ((select auth.uid()) = user_id);

create policy "save to own goals" on public.sources
  for insert with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))
  );

create policy "delete own sources" on public.sources
  for delete using ((select auth.uid()) = user_id);

-- Status and processing results are written by the server only (service role), so no update policy.
