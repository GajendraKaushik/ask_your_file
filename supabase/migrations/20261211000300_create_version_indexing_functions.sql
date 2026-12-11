-- Writes a version's chunks and switches it to active. Every function here is fenced by the
-- claim: it acts only while the job's attempt is the one that holds it and the version is still
-- processing. A worker whose claim was taken over (or whose version was cancelled) gets
-- CLAIM_LOST and changes nothing, so it can never delete or overwrite another attempt's work.

-- Returns the document id of the version when the claim is held, and raises CLAIM_LOST otherwise.
create or replace function public.assert_version_claim(
  p_version_id uuid,
  p_user_id uuid,
  p_attempt integer
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_document_id uuid;
begin
  select v.document_id into v_document_id
  from public.document_versions v
  join public.ingestion_jobs j on j.version_id = v.id
  where v.id = p_version_id and v.user_id = p_user_id
    and j.user_id = p_user_id and j.attempts = p_attempt
    and j.status = 'processing' and v.status = 'processing'
  for update of v;
  if not found then
    raise exception using errcode = 'P0001', message = 'CLAIM_LOST';
  end if;
  return v_document_id;
end;
$$;

-- Saves one batch of inactive chunks. The rows come from the worker, but the version, owner and
-- document are stamped here so a batch can never attach to another version.
create or replace function public.save_version_chunks(
  p_version_id uuid,
  p_user_id uuid,
  p_attempt integer,
  p_rows jsonb
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_document_id uuid;
begin
  v_document_id := public.assert_version_claim(p_version_id, p_user_id, p_attempt);
  insert into public.chunks (
    id, version_id, document_id, user_id, parent_chunk_id, chunk_index, kind, content,
    heading_path, page_start, page_end, spans, embedding
  )
  select r.id, p_version_id, v_document_id, p_user_id, r.parent_chunk_id, r.chunk_index,
         r.kind, r.content, r.heading_path, r.page_start, r.page_end, r.spans,
         r.embedding::extensions.vector
  from jsonb_to_recordset(p_rows) as r(
    id uuid, parent_chunk_id uuid, chunk_index integer, kind text, content text,
    heading_path text, page_start integer, page_end integer, spans jsonb, embedding text
  );
end;
$$;

-- Deletes every chunk of a version, which is how a retry starts clean and how a failed attempt
-- cleans up. It runs when the claim is held, or when the version was cancelled: a claim that has
-- been taken over deletes nothing, and neither does a version that is already active.
create or replace function public.discard_version_chunks(
  p_version_id uuid,
  p_user_id uuid,
  p_attempt integer
)
returns void
language sql
security invoker
set search_path = public, pg_temp
as $$
  delete from public.chunks c
  where c.version_id = p_version_id and c.user_id = p_user_id
    and (
      exists (
        select 1
        from public.ingestion_jobs j
        join public.document_versions v on v.id = j.version_id
        where v.id = p_version_id and j.user_id = p_user_id and j.attempts = p_attempt
          and j.status = 'processing' and v.status = 'processing'
      )
      or exists (
        select 1 from public.document_versions v
        where v.id = p_version_id and v.user_id = p_user_id and v.status = 'cancelled'
      )
    );
$$;

-- Makes the version the active one in a single transaction: the previous version is superseded
-- and its chunks are deleted, so the document never has two searchable versions.
create or replace function public.activate_document_version(
  p_version_id uuid,
  p_user_id uuid,
  p_attempt integer
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_document_id uuid;
begin
  v_document_id := public.assert_version_claim(p_version_id, p_user_id, p_attempt);
  if not exists (
    select 1 from public.chunks c where c.version_id = p_version_id and c.user_id = p_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'VERSION_HAS_NO_CHUNKS';
  end if;

  update public.document_versions
  set is_active = false, status = 'superseded'
  where document_id = v_document_id and user_id = p_user_id and is_active;

  delete from public.chunks
  where document_id = v_document_id and user_id = p_user_id and version_id <> p_version_id;

  update public.document_versions
  set is_active = true, status = 'ready', progress_percent = 100
  where id = p_version_id and user_id = p_user_id;

  update public.ingestion_jobs
  set status = 'done', locked_at = null
  where version_id = p_version_id and user_id = p_user_id and status = 'processing';
end;
$$;

revoke execute on function public.assert_version_claim(uuid, uuid, integer)
  from public, anon, authenticated;
revoke execute on function public.save_version_chunks(uuid, uuid, integer, jsonb)
  from public, anon, authenticated;
revoke execute on function public.discard_version_chunks(uuid, uuid, integer)
  from public, anon, authenticated;
revoke execute on function public.activate_document_version(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.save_version_chunks(uuid, uuid, integer, jsonb) to service_role;
grant execute on function public.discard_version_chunks(uuid, uuid, integer) to service_role;
grant execute on function public.activate_document_version(uuid, uuid, integer) to service_role;
