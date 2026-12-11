-- The version that activation replaces keeps its chunks, so the change summary can compare the two.
-- Chunks of any older version are still removed, so only one earlier version is ever kept.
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
  v_previous_version_id uuid;
begin
  v_document_id := public.assert_version_claim(p_version_id, p_user_id, p_attempt);
  if not exists (
    select 1 from public.chunks c where c.version_id = p_version_id and c.user_id = p_user_id
  ) then
    raise exception using errcode = 'P0001', message = 'VERSION_HAS_NO_CHUNKS';
  end if;

  select v.id into v_previous_version_id
  from public.document_versions v
  where v.document_id = v_document_id and v.user_id = p_user_id and v.is_active;

  update public.document_versions
  set is_active = false, status = 'superseded'
  where document_id = v_document_id and user_id = p_user_id and is_active;

  delete from public.chunks
  where document_id = v_document_id and user_id = p_user_id
    and version_id <> p_version_id
    and version_id is distinct from v_previous_version_id;

  update public.document_versions
  set is_active = true, status = 'ready', progress_percent = 100
  where id = p_version_id and user_id = p_user_id;

  update public.ingestion_jobs
  set status = 'done', locked_at = null
  where version_id = p_version_id and user_id = p_user_id and status = 'processing';
end;
$$;
