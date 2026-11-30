-- Phase 3: usage metering, and constraints for coaching data.

-- Adds to today's usage counters for one user. Called by the server (service role) only.
create function public.add_usage(
  p_user uuid,
  p_good_msgs int default 0,
  p_fallback_msgs int default 0,
  p_saves int default 0,
  p_spend_usd numeric default 0
)
returns public.usage
language sql
security definer
set search_path = ''
as $$
  insert into public.usage as u (user_id, date, good_model_msgs, fallback_msgs, saves, spend_usd)
  values (p_user, current_date, p_good_msgs, p_fallback_msgs, p_saves, p_spend_usd)
  on conflict (user_id, date) do update set
    good_model_msgs = u.good_model_msgs + excluded.good_model_msgs,
    fallback_msgs = u.fallback_msgs + excluded.fallback_msgs,
    saves = u.saves + excluded.saves,
    spend_usd = u.spend_usd + excluded.spend_usd
  returning u.*;
$$;

revoke execute on function public.add_usage(uuid, int, int, int, numeric) from public, anon, authenticated;
grant execute on function public.add_usage(uuid, int, int, int, numeric) to service_role;

-- Users may only tick off, dismiss or rate a next step; the text and citations stay as generated.
revoke update on public.next_steps from authenticated;
grant update (status, feedback) on public.next_steps to authenticated;

create index next_steps_goal_status_idx on public.next_steps (goal_id, status);
