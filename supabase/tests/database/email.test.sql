-- Database tests for Phase 4 (emails, pausing, activity). Run with: pnpm db:test
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.test');
insert into public.goals (id, user_id, name, level, hours_per_week, finish_line) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Learn React', 'beginner', 5, 'Ship an app');
insert into public.next_steps (id, goal_id, user_id, text) values
  ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
   '11111111-1111-1111-1111-111111111111', 'Build a counter');
insert into public.emails (user_id, goal_id, kind, subject) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'digest', 'Learn React: your week'),
  ('22222222-2222-2222-2222-222222222222', null, 'nudge', 'Bob''s nudge');

select has_table('public', 'emails', 'the emails table exists');
select isnt(
  (select email_token from public.users where id = '11111111-1111-1111-1111-111111111111'),
  null,
  'every user gets an email token for unsubscribe links'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is((select count(*)::int from public.emails), 1, 'a user sees only the emails sent to them');
select throws_ok(
  $$insert into public.emails (user_id, kind, subject) values ('11111111-1111-1111-1111-111111111111', 'digest', 'x')$$,
  '42501',
  null,
  'users cannot log emails (server only)'
);
select throws_ok(
  $$select email_token from public.users$$,
  '42501',
  null,
  'users cannot read their email token through the API'
);
select is(
  (select email_opt_out from public.users),
  false,
  'users can read their own email setting'
);
update public.users set email_opt_out = true;
select is(
  (select email_opt_out from public.users),
  false,
  'users cannot change their profile row directly (no update policy)'
);

update public.next_steps set status = 'done' where id = 'cccccccc-0000-0000-0000-000000000001';
select isnt(
  (select done_at from public.next_steps where id = 'cccccccc-0000-0000-0000-000000000001'),
  null,
  'finishing a step records when it was done'
);
update public.next_steps set status = 'open' where id = 'cccccccc-0000-0000-0000-000000000001';
select is(
  (select done_at from public.next_steps where id = 'cccccccc-0000-0000-0000-000000000001'),
  null,
  'reopening a step clears done_at'
);

update public.goals set paused_at = now(), last_opened_at = now() where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select isnt(
  (select paused_at from public.goals where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  null,
  'users can pause their own goal'
);

select * from finish();
rollback;
