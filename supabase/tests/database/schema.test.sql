-- Database tests for the initial schema. Run with: pnpm db:test
-- Runs in a transaction that is rolled back, so it leaves no data behind.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(34);

-- 1. All 8 tables exist.
select has_table('public', t, 'table ' || t || ' exists')
from unnest(array['users', 'goals', 'sources', 'chunks', 'briefs', 'next_steps', 'messages', 'usage']) as t;

-- 2. Row-level security is on for every table.
select is(
  (select count(*)::int from pg_tables
   where schemaname = 'public'
     and tablename in ('users', 'goals', 'sources', 'chunks', 'briefs', 'next_steps', 'messages', 'usage')
     and rowsecurity),
  8,
  'row-level security is enabled on all 8 tables'
);

-- 3. Sign-up trigger creates a profile row.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.test');

select is(
  (select count(*)::int from public.users
   where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
  2,
  'sign-up trigger created a profile for each new user'
);
select is(
  (select tier from public.users where id = '11111111-1111-1111-1111-111111111111'),
  'free',
  'new users start on the free tier'
);

-- 4. Alice creates a goal and a source as herself.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select lives_ok(
  $$insert into public.goals (id, user_id, name, level, hours_per_week, finish_line)
    values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
            'Learn and build a web app', 'beginner', 6, 'Deploy a working app with login')$$,
  'a user can create their own goal'
);
select lives_ok(
  $$insert into public.sources (id, goal_id, user_id, type, url, title, raw_text)
    values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
            '11111111-1111-1111-1111-111111111111', 'youtube', 'https://www.youtube.com/watch?v=x',
            'React crash course', 'transcript text')$$,
  'a user can save a source to their own goal'
);
select is((select count(*)::int from public.goals), 1, 'a user sees their own goal');

select throws_ok(
  $$insert into public.goals (user_id, name, level, hours_per_week, finish_line)
    values ('22222222-2222-2222-2222-222222222222', 'Sneaky', 'beginner', 1, 'x')$$,
  '42501',
  null,
  'a user cannot create a goal for someone else'
);
select throws_ok(
  $$insert into public.briefs (goal_id, user_id) values
    ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111')$$,
  '42501',
  null,
  'users cannot write briefs directly (server only)'
);
select throws_ok(
  $$insert into public.goals (user_id, name, level, hours_per_week, finish_line)
    values ('11111111-1111-1111-1111-111111111111', 'Bad level', 'expert', 5, 'x')$$,
  '23514',
  null,
  'goal level must be one of the allowed values'
);

-- 5. The server adds chunks with embeddings (as the database owner, like the service role).
reset role;
insert into public.chunks (id, source_id, goal_id, user_id, text, timestamp_sec, embedding) values
  ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'Components and props are the core of React', 760,
   (array[1.0::real] || array_fill(0.0::real, array[1535]))::extensions.vector),
  ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   'Deploy to Vercel early', 2050,
   (array[0.0::real, 1.0::real] || array_fill(0.0::real, array[1534]))::extensions.vector);

-- 6. Retrieval returns the closest passage first, only for the owner.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is(
  (select count(*)::int from public.match_chunks(
     'aaaaaaaa-0000-0000-0000-000000000001',
     (array[0.9::real, 0.1::real] || array_fill(0.0::real, array[1534]))::extensions.vector, 8)),
  2,
  'match_chunks returns the goal''s passages'
);
select is(
  (select text from public.match_chunks(
     'aaaaaaaa-0000-0000-0000-000000000001',
     (array[0.9::real, 0.1::real] || array_fill(0.0::real, array[1534]))::extensions.vector, 1)),
  'Components and props are the core of React',
  'match_chunks puts the closest passage first'
);
select is(
  (select timestamp_sec from public.match_chunks(
     'aaaaaaaa-0000-0000-0000-000000000001',
     (array[0.9::real, 0.1::real] || array_fill(0.0::real, array[1534]))::extensions.vector, 1)),
  760,
  'match_chunks returns the video timestamp for citations'
);

-- Full-text search: any word can match, best match first; vague questions fall back to recent passages.
select is(
  (select text from public.search_chunks('aaaaaaaa-0000-0000-0000-000000000001', 'how should I deploy?', 5) limit 1),
  'Deploy to Vercel early',
  'search_chunks finds the passage that shares words with the question'
);
select is(
  (select count(*)::int from public.search_chunks('aaaaaaaa-0000-0000-0000-000000000001', 'react on vercel', 5)),
  2,
  'search_chunks matches any word of the question, not all of them'
);
select is(
  (select count(*)::int from public.search_chunks('aaaaaaaa-0000-0000-0000-000000000001', 'quantum entanglement', 5)),
  2,
  'search_chunks falls back to recent passages when nothing matches'
);

-- Next steps: the owner can tick off or rate a step, but not rewrite it. Usage is server-only.
reset role;
insert into public.next_steps (id, goal_id, user_id, text, source_ids)
values ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
        '11111111-1111-1111-1111-111111111111', 'Build a tiny network', '{bbbbbbbb-0000-0000-0000-000000000001}');
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select lives_ok(
  $$update public.next_steps set status = 'done', feedback = 'up' where id = 'dddddddd-0000-4000-8000-000000000001'$$,
  'a user can tick off and rate their next step'
);
select throws_ok(
  $$update public.next_steps set text = 'Something else' where id = 'dddddddd-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'a user cannot rewrite a next step''s text'
);
select throws_ok(
  $$select public.add_usage('11111111-1111-1111-1111-111111111111', 0, 0, 0, -100)$$,
  '42501',
  null,
  'users cannot change their own usage counters'
);

-- Even the owner has no update policy on sources: this changes nothing (checked in section 8).
update public.sources set status = 'ready' where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- 7. Bob cannot see any of Alice's data.
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select is((select count(*)::int from public.goals), 0, 'another user cannot see the goal');
select is((select count(*)::int from public.sources), 0, 'another user cannot see the sources');
select is(
  (select count(*)::int from public.match_chunks(
     'aaaaaaaa-0000-0000-0000-000000000001',
     (array[1.0::real] || array_fill(0.0::real, array[1535]))::extensions.vector, 8)),
  0,
  'another user gets no passages from match_chunks'
);
select is(
  (select count(*)::int from public.search_chunks('aaaaaaaa-0000-0000-0000-000000000001', 'react', 5)),
  0,
  'another user gets no passages from search_chunks'
);

select throws_ok(
  $$insert into public.sources (goal_id, user_id, type, url, title, raw_text)
    values ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
            'page', 'https://example.test', 'Sneaky', 'text')$$,
  '42501',
  null,
  'a user cannot save a source to someone else''s goal'
);
-- 8. Deleting a goal removes everything under it.
reset role;
select is(
  (select status from public.sources where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'queued',
  'users cannot change a source''s processing status (server only)'
);
select is(
  (select (public.add_usage('11111111-1111-1111-1111-111111111111', 1, 0, 0, 0.0123)).good_model_msgs
   + (public.add_usage('11111111-1111-1111-1111-111111111111', 1, 0, 0, 0.0123)).good_model_msgs),
  3,
  'add_usage adds to today''s counters'
);
delete from public.goals where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.sources where goal_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from public.chunks where goal_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  0,
  'deleting a goal also deletes its sources and chunks'
);

select * from finish();
rollback;
