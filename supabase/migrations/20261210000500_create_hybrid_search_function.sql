-- Returns the caller's best vector and keyword candidates from active versions only, with the
-- rank of each candidate in both lists (null when absent) so the API can fuse them with RRF.
-- security invoker: RLS applies, and the explicit user filter keeps the plan on the user index.

create or replace function public.search_chunks_hybrid(
  query_embedding extensions.vector(384),
  query_text text,
  match_count integer default 20,
  filter_document_ids uuid[] default null
)
returns table (
  chunk_id uuid,
  document_id uuid,
  version_id uuid,
  parent_chunk_id uuid,
  kind text,
  content text,
  heading_path text,
  page_start integer,
  page_end integer,
  spans jsonb,
  vector_rank integer,
  keyword_rank integer
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with eligible_chunks as materialized (
    select c.*
    from public.chunks c
    join public.document_versions v on v.id = c.version_id
    where c.user_id = (select auth.uid())
      and v.is_active
      and (filter_document_ids is null or c.document_id = any (filter_document_ids))
  ),
  vector_hits as (
    select e.id, row_number() over (order by e.embedding <=> query_embedding)::integer as rank
    from eligible_chunks e
    order by e.embedding <=> query_embedding
    limit match_count
  ),
  keyword_query as (
    select websearch_to_tsquery('english', coalesce(query_text, '')) as query
  ),
  keyword_hits as (
    select e.id, row_number() over (order by ts_rank_cd(e.fts, k.query) desc)::integer as rank
    from eligible_chunks e
    cross join keyword_query k
    where e.fts @@ k.query
    order by ts_rank_cd(e.fts, k.query) desc
    limit match_count
  )
  select
    e.id, e.document_id, e.version_id, e.parent_chunk_id, e.kind, e.content, e.heading_path,
    e.page_start, e.page_end, e.spans, vh.rank, kh.rank
  from eligible_chunks e
  left join vector_hits vh on vh.id = e.id
  left join keyword_hits kh on kh.id = e.id
  where vh.id is not null or kh.id is not null;
$$;

revoke execute on function public.search_chunks_hybrid(extensions.vector, text, integer, uuid[])
  from anon, public;
grant execute on function public.search_chunks_hybrid(extensions.vector, text, integer, uuid[])
  to authenticated;
