-- Phase 4: weekly digest, nudges and check-ins by email, plus the activity they are based on.

-- Email preferences. The token goes into unsubscribe and pause links, so they work without signing in.
alter table public.users
  add column email_opt_out boolean not null default false,
  add column email_token uuid not null default gen_random_uuid();
create unique index users_email_token_idx on public.users (email_token);

-- A paused goal gets no email. last_opened_at is when the user last looked at the goal (side panel or web).
alter table public.goals
  add column paused_at timestamptz,
  add column last_opened_at timestamptz;

-- When a next step was finished, for "steps done this week". Set by a trigger, since users may only change status.
alter table public.next_steps add column done_at timestamptz;

create function public.set_next_step_done_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    new.done_at := now();
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  return new;
end;
$$;

create trigger next_steps_done_at
  before update of status on public.next_steps
  for each row execute function public.set_next_step_done_at();

-- Every email we send, for the stop rule ("3 emails ignored, stop sending") and open/click rates.
create table public.emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  kind text not null check (kind in ('digest', 'nudge', 'checkin')),
  subject text not null,
  status text not null default 'sent' check (status in ('sent', 'failed')),
  provider_id text,
  error text,
  sent_at timestamptz not null default now(),
  clicked_at timestamptz
);
create index emails_user_id_idx on public.emails (user_id, sent_at desc);
create index emails_goal_id_idx on public.emails (goal_id, sent_at desc);

-- Users can see what was sent to them; only the server (service role) writes.
alter table public.emails enable row level security;
create policy "own emails" on public.emails
  for select using ((select auth.uid()) = user_id);

-- The email token is a secret for links, so it isn't readable through the API: signed-in users can read
-- every other column of their own profile row.
revoke select on public.users from anon, authenticated;
grant select (id, email, tier, created_at, email_opt_out) on public.users to authenticated;
