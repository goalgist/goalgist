-- GoalGist initial schema (Phase 1). Tables follow the product plan.
-- Every table is protected by row-level security: users only see their own rows.

create extension if not exists vector with schema extensions;

-- Profiles: one row per auth user, with the subscription tier.
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  tier text not null default 'free' check (tier in ('free', 'pro')),
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null,
  description text,
  level text not null check (level in ('beginner', 'some_experience', 'experienced')),
  hours_per_week int not null check (hours_per_week between 1 and 80),
  finish_line text not null,
  stage text not null default 'learning' check (stage in ('learning', 'planning', 'building', 'launching')),
  roadmap jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index goals_user_id_idx on public.goals (user_id);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null check (type in ('page', 'selection', 'youtube', 'pdf')),
  url text not null,
  title text not null default '',
  note text,
  raw_text text not null,
  key_points jsonb not null default '[]'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'processing', 'ready', 'failed')),
  created_at timestamptz not null default now()
);
create index sources_goal_id_idx on public.sources (goal_id);

-- 1536 dimensions matches OpenAI text-embedding-3-small; change if another embeddings model is chosen.
create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  text text not null,
  timestamp_sec int,
  embedding extensions.vector(1536)
);
create index chunks_goal_id_idx on public.chunks (goal_id);
create index chunks_embedding_idx on public.chunks using hnsw (embedding extensions.vector_cosine_ops);

create table public.briefs (
  goal_id uuid primary key references public.goals (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  content jsonb not null default '{"knowns":[],"insights":[],"openQuestions":[],"decisions":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.next_steps (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  text text not null,
  source_ids uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  feedback text check (feedback in ('up', 'down')),
  created_at timestamptz not null default now()
);
create index next_steps_goal_id_idx on public.next_steps (goal_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  cited_chunk_ids uuid[] not null default '{}',
  model_tier text check (model_tier in ('good', 'fallback')),
  created_at timestamptz not null default now()
);
create index messages_goal_id_idx on public.messages (goal_id, created_at);

-- Daily usage counters for limits and spend caps. Written by the server (service role) only.
create table public.usage (
  user_id uuid not null references public.users (id) on delete cascade,
  date date not null default current_date,
  good_model_msgs int not null default 0,
  fallback_msgs int not null default 0,
  saves int not null default 0,
  spend_usd numeric(10, 4) not null default 0,
  primary key (user_id, date)
);

-- Row-level security.
alter table public.users enable row level security;
alter table public.goals enable row level security;
alter table public.sources enable row level security;
alter table public.chunks enable row level security;
alter table public.briefs enable row level security;
alter table public.next_steps enable row level security;
alter table public.messages enable row level security;
alter table public.usage enable row level security;

create policy "own profile" on public.users
  for select using ((select auth.uid()) = id);

create policy "own goals" on public.goals
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own sources" on public.sources
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own chunks" on public.chunks
  for select using ((select auth.uid()) = user_id);
create policy "own briefs" on public.briefs
  for select using ((select auth.uid()) = user_id);
create policy "own next steps" on public.next_steps
  for select using ((select auth.uid()) = user_id);
create policy "update own next steps" on public.next_steps
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own messages" on public.messages
  for select using ((select auth.uid()) = user_id);
create policy "own usage" on public.usage
  for select using ((select auth.uid()) = user_id);

-- Create a profile row whenever someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email) values (new.id, coalesce(new.email, ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Retrieval: top passages for one goal, closest first. Runs as the caller, so RLS still applies.
create function public.match_chunks(p_goal_id uuid, p_query extensions.vector(1536), p_count int default 8)
returns table (id uuid, source_id uuid, text text, timestamp_sec int, similarity float)
language sql
stable
set search_path = ''
as $$
  select c.id, c.source_id, c.text, c.timestamp_sec,
         1 - (c.embedding operator(extensions.<=>) p_query) as similarity
  from public.chunks c
  where c.goal_id = p_goal_id and c.embedding is not null
  order by c.embedding operator(extensions.<=>) p_query
  limit p_count;
$$;
