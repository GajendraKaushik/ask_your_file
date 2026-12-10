-- Ingestion queue operations, used only by the worker (service role). Each runs in one
-- transaction so a crash never leaves a job half-updated.

-- Claims the oldest runnable job. SKIP LOCKED lets several workers poll the same table
-- without ever claiming the same job twice.
create or replace function public.claim_next_ingestion_job()
returns table (
  job_id uuid,
  version_id uuid,
  document_id uuid,
  user_id uuid,
  storage_path text,
  mime_type text,
  byte_size bigint,
  sha256 text,
  attempts integer
)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_job_id uuid;
begin
  select j.id into v_job_id
  from public.ingestion_jobs j
  where j.status = 'queued' and j.run_after <= now()
  order by j.run_after
  for update skip locked
  limit 1;
  if v_job_id is null then return; end if;

  update public.ingestion_jobs j
  set status = 'processing', locked_at = now(), attempts = j.attempts + 1
  where j.id = v_job_id;
  update public.document_versions v
  set status = 'processing', progress_percent = 0
  from public.ingestion_jobs j
  where j.id = v_job_id and v.id = j.version_id;

  return query
  select j.id, v.id, v.document_id, v.user_id, v.storage_path, v.mime_type, v.byte_size,
         v.sha256, j.attempts
  from public.ingestion_jobs j
  join public.document_versions v on v.id = j.version_id
  where j.id = v_job_id;
end;
$$;

-- Records a failed attempt. With a retry delay the job goes back to the queue; without one
-- (permanent failure, or retries used up) the version is marked failed with a user-facing code.
create or replace function public.record_ingestion_failure(
  p_job_id uuid,
  p_failure_code text,
  p_error_detail text,
  p_retry_after_seconds integer
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if p_retry_after_seconds is not null then
    update public.ingestion_jobs
    set status = 'queued',
        locked_at = null,
        last_error = left(p_error_detail, 2000),
        run_after = now() + make_interval(secs => p_retry_after_seconds)
    where id = p_job_id and status = 'processing';
    update public.document_versions v set status = 'queued'
    from public.ingestion_jobs j
    where j.id = p_job_id and v.id = j.version_id and v.status = 'processing';
    return;
  end if;

  update public.ingestion_jobs
  set status = 'failed', locked_at = null, last_error = left(p_error_detail, 2000)
  where id = p_job_id and status = 'processing';
  update public.document_versions v
  set status = 'failed', failure_code = p_failure_code
  from public.ingestion_jobs j
  where j.id = p_job_id and v.id = j.version_id and v.status = 'processing';
end;
$$;

-- Run when a worker starts and periodically after:
--   * jobs stuck in 'processing' (their worker died) go back to the queue;
--   * jobs stuck in 'awaiting_upload' (the API stored the file but never released the job) are
--     released when the stored file matches, otherwise cancelled.
create or replace function public.recover_stale_ingestion_jobs(p_stale_after_seconds integer)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_cutoff timestamptz := now() - make_interval(secs => p_stale_after_seconds);
  v_recovered integer;
  v_released integer;
  v_cancelled integer;
begin
  with stuck as (
    update public.ingestion_jobs j
    set status = 'queued', locked_at = null, run_after = now()
    where j.status = 'processing' and j.locked_at < v_cutoff
    returning j.version_id
  )
  update public.document_versions v set status = 'queued'
  from stuck where v.id = stuck.version_id and v.status = 'processing';
  get diagnostics v_recovered = row_count;

  update public.ingestion_jobs j
  set status = 'queued', run_after = now()
  from public.document_versions v
  join storage.objects o on o.bucket_id = 'documents' and o.name = v.storage_path
  where j.status = 'awaiting_upload'
    and j.created_at < v_cutoff
    and v.id = j.version_id
    and (o.metadata ->> 'size')::bigint = v.byte_size;
  get diagnostics v_released = row_count;

  with abandoned as (
    update public.ingestion_jobs j
    set status = 'cancelled'
    where j.status = 'awaiting_upload' and j.created_at < v_cutoff
    returning j.version_id
  )
  update public.document_versions v set status = 'cancelled'
  from abandoned where v.id = abandoned.version_id;
  get diagnostics v_cancelled = row_count;

  return v_recovered + v_released + v_cancelled;
end;
$$;

revoke execute on function public.claim_next_ingestion_job() from public, anon, authenticated;
revoke execute on function public.record_ingestion_failure(uuid, text, text, integer)
  from public, anon, authenticated;
revoke execute on function public.recover_stale_ingestion_jobs(integer)
  from public, anon, authenticated;
grant execute on function public.claim_next_ingestion_job() to service_role;
grant execute on function public.record_ingestion_failure(uuid, text, text, integer)
  to service_role;
grant execute on function public.recover_stale_ingestion_jobs(integer) to service_role;
