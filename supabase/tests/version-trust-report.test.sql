-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('dddddddd-0000-4000-8000-000000000001', 'trust@example.test');
insert into public.documents (id, user_id, title) values
  ('d0000000-0000-4000-8000-00000000000d', 'dddddddd-0000-4000-8000-000000000001', 'Trust');
insert into public.document_versions
  (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size, status)
values
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-00000000000d',
   'dddddddd-0000-4000-8000-000000000001', 1, 'dddddddd-0000-4000-8000-000000000001/t/v1.pdf',
   repeat('e', 64), 'application/pdf', 100, 'processing');
insert into public.ingestion_jobs (id, version_id, user_id, status, attempts) values
  ('d6000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001',
   'dddddddd-0000-4000-8000-000000000001', 'processing', 1);

select lives_ok(
  $$ select public.save_version_trust_report('d1000000-0000-4000-8000-000000000001',
       'dddddddd-0000-4000-8000-000000000001', 1,
       '{"hiddenTextCount": 2, "hiddenTextPages": [1], "instructionLikeCount": 0,
         "instructionLikePages": [], "invisibleCharacterCount": 0, "scannedPages": [],
         "summary": null, "suggestedQuestions": []}'::jsonb) $$,
  'the claim holder can store the trust report');
select is((select trust_report->>'hiddenTextCount' from public.document_versions
           where id = 'd1000000-0000-4000-8000-000000000001'), '2',
  'the stored report is readable on the version');
select throws_ok(
  $$ select public.save_version_trust_report('d1000000-0000-4000-8000-000000000001',
       'dddddddd-0000-4000-8000-000000000001', 2, '{}'::jsonb) $$,
  'P0001', 'CLAIM_LOST', 'a fenced-out attempt cannot overwrite the report');
select throws_ok(
  $$ select public.save_version_trust_report('d1000000-0000-4000-8000-000000000001',
       'eeeeeeee-0000-4000-8000-000000000001', 1, '{}'::jsonb) $$,
  'P0001', 'CLAIM_LOST', 'another user cannot store a report on the version');

select * from finish();
rollback;
