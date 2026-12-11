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
-- p_attempt fences the write: a worker whose claim has since been taken over changes nothing.
create or replace function public.record_ingestion_failure(
  p_job_id uuid,
  p_attempt integer,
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
  -- The version changes only for the job row that this attempt's fence matched, so a late
  -- report from an earlier attempt matches nothing and leaves the newer claim alone.
  if p_retry_after_seconds is not null then
    with fenced as (
      update public.ingestion_jobs
      set status = 'queued',
          locked_at = null,
          last_error = left(p_error_detail, 2000),
          run_after = now() + make_interval(secs => p_retry_after_seconds)
      where id = p_job_id and status = 'processing' and attempts = p_attempt
      returning version_id
    )
    update public.document_versions v set status = 'queued'
    from fenced f
    where v.id = f.version_id and v.status = 'processing';
    return;
  end if;

  with fenced as (
    update public.ingestion_jobs
    set status = 'failed', locked_at = null, last_error = left(p_error_detail, 2000)
    where id = p_job_id and status = 'processing' and attempts = p_attempt
    returning version_id
  )
  update public.document_versions v
  set status = 'failed', failure_code = p_failure_code
  from fenced f
  where v.id = f.version_id and v.status = 'processing';
end;
$$;

-- Run when a worker starts and periodically after:
--   * jobs stuck in 'processing' (their worker died) go back to the queue, or fail once they have
--     used all their attempts, so a file that kills the worker every time can't loop forever;
--   * jobs stuck in 'awaiting_upload' (the API stored the file but never released the job) are
--     released when the stored file matches, otherwise cancelled.
create or replace function public.recover_stale_ingestion_jobs(
  p_stale_after_seconds integer,
  p_max_attempts integer
)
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
    set status = case when j.attempts >= p_max_attempts then 'failed' else 'queued' end,
        locked_at = null,
        run_after = now(),
        last_error = 'the worker stopped before the job finished'
    where j.status = 'processing' and j.locked_at < v_cutoff
    returning j.version_id, j.status as job_status
  ), versions as (
    update public.document_versions v
    set status = case when s.job_status = 'failed' then 'failed' else 'queued' end,
        failure_code = case when s.job_status = 'failed' then 'INGESTION_FAILED' else v.failure_code end
    from stuck s
    where v.id = s.version_id and v.status = 'processing'
    returning v.id
  )
  select count(*) into v_recovered from stuck;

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
revoke execute on function public.record_ingestion_failure(uuid, integer, text, text, integer)
  from public, anon, authenticated;
revoke execute on function public.recover_stale_ingestion_jobs(integer, integer)
  from public, anon, authenticated;
grant execute on function public.claim_next_ingestion_job() to service_role;
grant execute on function public.record_ingestion_failure(uuid, integer, text, text, integer)
  to service_role;
grant execute on function public.recover_stale_ingestion_jobs(integer, integer) to service_role;
