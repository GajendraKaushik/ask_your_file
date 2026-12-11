-- "Replace" only goes one way: the newer document must be searchable and the older one must be
-- created before it and not replaced already. Anything else gets the same answer for every caller.
create or replace function public.replace_previous_document(p_document_id uuid, p_previous_document_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.assert_owned_document_pair(p_document_id, p_previous_document_id);
  if not exists (
    select 1 from public.document_versions v
    where v.document_id = p_document_id and v.user_id = auth.uid() and v.is_active
  ) or not exists (
    select 1
    from public.documents newer
    join public.documents older on older.id = p_previous_document_id
    where newer.id = p_document_id and newer.user_id = auth.uid()
      and older.created_at < newer.created_at and older.superseded_by_document_id is null
  ) then
    raise exception using errcode = 'P0001', message = 'DOCUMENT_NOT_REPLACEABLE';
  end if;

  update public.document_versions
  set is_active = false
  where document_id = p_previous_document_id and user_id = auth.uid() and is_active;

  -- A version of the replaced document still being ingested must not become searchable later.
  update public.document_versions
  set status = 'cancelled'
  where document_id = p_previous_document_id and user_id = auth.uid()
    and status in ('queued', 'processing');
  update public.ingestion_jobs j
  set status = 'cancelled'
  from public.document_versions v
  where j.version_id = v.id and v.document_id = p_previous_document_id and v.user_id = auth.uid()
    and j.status in ('awaiting_upload', 'queued', 'processing');

  update public.documents
  set superseded_by_document_id = p_document_id
  where id = p_previous_document_id and user_id = auth.uid();
end;
$$;
