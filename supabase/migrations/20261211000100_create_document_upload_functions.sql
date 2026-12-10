-- Upload flow (all as the signed-in user, never the service role):
--   1. register_document_upload  : checks caps, dedupes, creates document/version/job atomically
--   2. client uploads the file to the returned storage_path (storage policy accepts only that path)
--   3. mark_document_upload_complete : job awaiting_upload -> queued, so the worker may claim it
--   or cancel_document_upload    : compensates when step 2 fails
-- Errors are raised with SQLSTATE P0001 and an API error code as the message.

-- Must equal MAX_DOCUMENTS_PER_USER, MAX_STORAGE_BYTES_PER_USER and MAX_UPLOAD_BYTES in
-- packages/shared/src/limits.ts.
create or replace function public.document_limits()
returns table (max_documents integer, max_storage_bytes bigint, max_upload_bytes bigint)
language sql
immutable
as $$ select 25, 200::bigint * 1024 * 1024, 20::bigint * 1024 * 1024 $$;

-- The only accepted (mime type, file extension) pairs; must match SUPPORTED_MIME_TYPES.
create or replace function public.is_supported_upload_type(p_mime_type text, p_file_extension text)
returns boolean
language sql
immutable
as $$
  select (p_mime_type, p_file_extension) in (
    ('application/pdf', 'pdf'),
    ('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'),
    ('text/plain', 'txt'),
    ('text/markdown', 'md')
  )
$$;

-- Bytes a user occupies: the real size of every file in their folder (whatever state its rows
-- are in), plus a full upload allowance for each registration whose file hasn't arrived yet.
-- Declared sizes are never trusted, and files left behind by any path still count.
create or replace function public.measure_used_storage_bytes(p_user_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce((
      select sum(coalesce((o.metadata ->> 'size')::bigint, l.max_upload_bytes))
      from storage.objects o
      where o.bucket_id = 'documents' and o.name like p_user_id::text || '/%'
    ), 0)
    + coalesce((
      select count(*) * l.max_upload_bytes
      from public.ingestion_jobs j
      join public.document_versions v on v.id = j.version_id
      where j.user_id = p_user_id
        and j.status = 'awaiting_upload'
        and not exists (
          select 1 from storage.objects o
          where o.bucket_id = 'documents' and o.name = v.storage_path
        )
    ), 0)
  from public.document_limits() as l
$$;

create or replace function public.register_document_upload(
  p_title text,
  p_sha256 text,
  p_mime_type text,
  p_byte_size bigint,
  p_file_extension text,
  p_replace_document_id uuid default null
)
returns table (document_id uuid, version_id uuid, version_number integer, storage_path text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_limits record;
  v_document_id uuid := p_replace_document_id;
  v_version_id uuid := gen_random_uuid();
  v_version_number integer;
  v_storage_path text;
  v_existing_document_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;
  -- The function is callable directly over the API, so it re-checks what the API validated.
  select * into v_limits from public.document_limits();
  if not public.is_supported_upload_type(p_mime_type, p_file_extension) then
    raise exception using errcode = 'P0001', message = 'UNSUPPORTED_FILE_TYPE';
  end if;
  if p_byte_size <= 0 or p_byte_size > v_limits.max_upload_bytes then
    raise exception using errcode = 'P0001', message = 'FILE_TOO_LARGE';
  end if;

  -- One upload registration at a time per user, so caps can't be exceeded by parallel requests.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select v.document_id into v_existing_document_id
  from public.document_versions v
  where v.user_id = v_user_id
    and v.sha256 = p_sha256
    and v.status in ('queued', 'processing', 'ready')
  limit 1;
  if v_existing_document_id is not null then
    raise exception using
      errcode = 'P0001',
      message = 'DUPLICATE_DOCUMENT',
      detail = v_existing_document_id::text;
  end if;

  if public.measure_used_storage_bytes(v_user_id) + v_limits.max_upload_bytes
     > v_limits.max_storage_bytes then
    raise exception using errcode = 'P0001', message = 'STORAGE_LIMIT_REACHED';
  end if;

  if v_document_id is null then
    if (select count(*) from public.documents d where d.user_id = v_user_id) >= v_limits.max_documents then
      raise exception using errcode = 'P0001', message = 'DOCUMENT_LIMIT_REACHED';
    end if;
    insert into public.documents (user_id, title)
    values (v_user_id, p_title)
    returning id into v_document_id;
  else
    perform 1 from public.documents d
    where d.id = v_document_id and d.user_id = v_user_id
    for update;
    if not found then
      raise exception using errcode = 'P0001', message = 'DOCUMENT_NOT_FOUND';
    end if;
    -- A newer upload wins over any version of this document that is still waiting or processing.
    update public.document_versions v set status = 'cancelled'
    where v.document_id = v_document_id and v.status in ('queued', 'processing');
    update public.ingestion_jobs j set status = 'cancelled'
    from public.document_versions v
    where j.version_id = v.id and v.document_id = v_document_id
      and j.status in ('awaiting_upload', 'queued', 'processing');
  end if;

  select coalesce(max(v.version_number), 0) + 1 into v_version_number
  from public.document_versions v where v.document_id = v_document_id;
  v_storage_path := format('%s/%s/v%s.%s', v_user_id, v_document_id, v_version_number, p_file_extension);

  insert into public.document_versions
    (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size)
  values
    (v_version_id, v_document_id, v_user_id, v_version_number, v_storage_path, p_sha256,
     p_mime_type, p_byte_size);
  insert into public.ingestion_jobs (version_id, user_id, status)
  values (v_version_id, v_user_id, 'awaiting_upload');

  return query select v_document_id, v_version_id, v_version_number, v_storage_path;
end;
$$;

-- Releases a job only when the stored file exists and its real size is the registered size.
-- Returns false when a newer upload of the same document cancelled this one meanwhile.
create or replace function public.mark_document_upload_complete(p_version_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_stored_as_registered boolean;
begin
  select exists (
    select 1
    from public.document_versions v
    join storage.objects o on o.bucket_id = 'documents' and o.name = v.storage_path
    where v.id = p_version_id
      and v.user_id = auth.uid()
      and (o.metadata ->> 'size')::bigint = v.byte_size
  ) into v_is_stored_as_registered;

  update public.ingestion_jobs j set status = 'queued', run_after = now()
  where j.version_id = p_version_id
    and j.user_id = auth.uid()
    and j.status = 'awaiting_upload'
    and v_is_stored_as_registered;
  if found then return true; end if;

  if not v_is_stored_as_registered and exists (
    select 1 from public.ingestion_jobs j
    where j.version_id = p_version_id and j.user_id = auth.uid() and j.status = 'awaiting_upload'
  ) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'stored file is missing or does not match the registered size';
  end if;
  return false;
end;
$$;

-- Rolls back a registration whose file write failed. If a file did land at the path (e.g. the
-- write timed out after succeeding), the version is kept as cancelled so its bytes still count
-- and its version number is never reused; the worker deletes both later.
create or replace function public.cancel_document_upload(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_document_id uuid;
begin
  if exists (
    select 1
    from public.document_versions v
    join storage.objects o on o.bucket_id = 'documents' and o.name = v.storage_path
    where v.id = p_version_id and v.user_id = auth.uid()
  ) then
    update public.document_versions v set status = 'cancelled'
    where v.id = p_version_id and v.user_id = auth.uid();
    update public.ingestion_jobs j set status = 'cancelled'
    where j.version_id = p_version_id and j.user_id = auth.uid();
    return;
  end if;

  delete from public.document_versions v
  using public.ingestion_jobs j
  where v.id = p_version_id
    and v.user_id = auth.uid()
    and j.version_id = v.id
    and j.status = 'awaiting_upload'
  returning v.document_id into v_document_id;

  if v_document_id is not null then
    delete from public.documents d
    where d.id = v_document_id
      and not exists (select 1 from public.document_versions v where v.document_id = d.id);
  end if;
end;
$$;

revoke execute on function public.register_document_upload(text, text, text, bigint, text, uuid)
  from public, anon;
revoke execute on function public.mark_document_upload_complete(uuid) from public, anon;
revoke execute on function public.cancel_document_upload(uuid) from public, anon;
revoke execute on function public.document_limits() from public, anon;
revoke execute on function public.is_supported_upload_type(text, text) from public, anon;
revoke execute on function public.measure_used_storage_bytes(uuid) from public, anon, authenticated;

-- Deleting a document must also delete its files, so it goes through the deletion flow
-- (CWYD-020) instead of a direct row delete that would leave files behind.
revoke delete on public.documents from authenticated;
grant execute on function public.register_document_upload(text, text, text, bigint, text, uuid)
  to authenticated;
grant execute on function public.mark_document_upload_complete(uuid) to authenticated;
grant execute on function public.cancel_document_upload(uuid) to authenticated;
