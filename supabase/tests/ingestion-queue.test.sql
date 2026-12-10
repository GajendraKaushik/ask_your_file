-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000001', 'q@example.test');
insert into public.documents (id, user_id, title) values
  ('a0000000-0000-4000-8000-00000000000d', 'aaaaaaaa-0000-4000-8000-000000000001', 'Queue');
insert into public.document_versions
  (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size)
values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 1, 'aaaaaaaa-0000-4000-8000-000000000001/a/v1.pdf',
   repeat('a', 64), 'application/pdf', 100),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 2, 'aaaaaaaa-0000-4000-8000-000000000001/a/v2.pdf',
   repeat('b', 64), 'application/pdf', 100),
  ('a3000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 3, 'aaaaaaaa-0000-4000-8000-000000000001/a/v3.pdf',
   repeat('c', 64), 'application/pdf', 100);
insert into public.ingestion_jobs (id, version_id, user_id, status, run_after, created_at) values
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'queued', now() - interval '1 minute', now()),
  ('b2000000-0000-4000-8000-000000000002', 'a2000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001', 'awaiting_upload', now(), now() - interval '1 hour'),
  ('b3000000-0000-4000-8000-000000000003', 'a3000000-0000-4000-8000-000000000003',
   'aaaaaaaa-0000-4000-8000-000000000001', 'awaiting_upload', now(), now() - interval '1 hour');
insert into storage.objects (bucket_id, name, metadata) values
  ('documents', 'aaaaaaaa-0000-4000-8000-000000000001/a/v2.pdf', '{"size": 100}');

create temporary table first_claim on commit drop as
select * from public.claim_next_ingestion_job();

select is((select job_id from first_claim), 'b1000000-0000-4000-8000-000000000001'::uuid,
  'the oldest queued job is claimed');
select is((select status from public.document_versions
           where id = 'a1000000-0000-4000-8000-000000000001'), 'processing',
  'claiming a job marks its version as processing');
select is((select count(*) from public.claim_next_ingestion_job()), 0::bigint,
  'a claimed job is never handed out twice');

select public.record_ingestion_failure(
  'b1000000-0000-4000-8000-000000000001', 'INGESTION_FAILED', 'storage timeout', 30);
select is((select status from public.ingestion_jobs
           where id = 'b1000000-0000-4000-8000-000000000001'), 'queued',
  'a transient failure puts the job back in the queue');
select ok((select run_after > now() from public.ingestion_jobs
           where id = 'b1000000-0000-4000-8000-000000000001'),
  'a retried job waits before it can be claimed again');
select is((select count(*) from public.claim_next_ingestion_job()), 0::bigint,
  'a job waiting to retry is not claimable yet');

update public.ingestion_jobs set run_after = now() - interval '1 second'
where id = 'b1000000-0000-4000-8000-000000000001';
create temporary table retry_claim on commit drop as select * from public.claim_next_ingestion_job();
select public.record_ingestion_failure(
  'b1000000-0000-4000-8000-000000000001', 'PDF_PASSWORD_PROTECTED', 'PasswordException', null);
select is((select status || ':' || failure_code from public.document_versions
           where id = 'a1000000-0000-4000-8000-000000000001'), 'failed:PDF_PASSWORD_PROTECTED',
  'a permanent failure marks the version failed with a user-facing code');

update public.ingestion_jobs
set status = 'processing', locked_at = now() - interval '1 hour'
where id = 'b1000000-0000-4000-8000-000000000001';
update public.document_versions set status = 'processing'
where id = 'a1000000-0000-4000-8000-000000000001';

select is(public.recover_stale_ingestion_jobs(600), 3,
  'recovery handles a dead worker''s job and both stuck uploads');
select is((select status from public.ingestion_jobs
           where id = 'b1000000-0000-4000-8000-000000000001'), 'queued',
  'a job whose worker died is queued again');
select is((select status from public.ingestion_jobs
           where id = 'b2000000-0000-4000-8000-000000000002'), 'queued',
  'a stuck upload whose file arrived intact is released');
select is((select status from public.document_versions
           where id = 'a3000000-0000-4000-8000-000000000003'), 'cancelled',
  'a stuck upload whose file never arrived is cancelled');

select * from finish();
rollback;
