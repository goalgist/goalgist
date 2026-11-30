-- Search saved passages with Postgres full-text search, so chat needs no embeddings provider.
-- Embeddings stay optional (chunks.embedding may be null).

alter table public.chunks
  add column fts tsvector generated always as (to_tsvector('english', text)) stored;

create index chunks_fts_idx on public.chunks using gin (fts);

-- Candidate passages for a question in one goal, best first. Any word of the question can match
-- (OR, not AND), ranked by how often and how close together the words appear.
-- When nothing matches (for example a vague question), returns the opening passages of the goal's
-- most recent saves so the caller can still choose from something.
-- Runs as the caller, so row-level security limits it to the user's own chunks.
create function public.search_chunks(p_goal_id uuid, p_query text, p_count int default 24)
returns table (id uuid, source_id uuid, text text, timestamp_sec int, rank real)
language plpgsql
stable
set search_path = ''
as $$
declare
  q tsquery;
begin
  q := nullif(replace(plainto_tsquery('english', p_query)::text, '&', '|'), '')::tsquery;

  if q is not null then
    return query
      select c.id, c.source_id, c.text, c.timestamp_sec, ts_rank_cd(c.fts, q) as rank
      from public.chunks c
      where c.goal_id = p_goal_id and c.fts @@ q
      order by rank desc
      limit p_count;
    if found then
      return;
    end if;
  end if;

  return query
    select c.id, c.source_id, c.text, c.timestamp_sec, 0::real as rank
    from public.chunks c
    join public.sources s on s.id = c.source_id
    where c.goal_id = p_goal_id
    order by s.created_at desc, c.timestamp_sec nulls first
    limit p_count;
end;
$$;
