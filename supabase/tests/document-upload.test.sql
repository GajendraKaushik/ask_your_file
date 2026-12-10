-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'uploader-a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'uploader-b@example.test');

set local role authenticated;
set local request.jwt.claim.sub to 'aaaaaaaa-0000-4000-8000-000000000001';

create temporary table first_upload on commit drop as
select * from public.register_document_upload(
  'Policy.pdf', repeat('a', 64), 'application/pdf', 1000, 'pdf', null
);

select is(
  (select storage_path from first_upload),
  format('aaaaaaaa-0000-4000-8000-000000000001/%s/v1.pdf', (select document_id from first_upload)),
  'a new upload gets version 1 in the owner''s folder'
);

select throws_ok(
  $$select * from public.register_document_upload(
      'Copy.pdf', repeat('a', 64), 'application/pdf', 1000, 'pdf', null)$$,
  'P0001',
  'DUPLICATE_DOCUMENT',
  'the same file can''t be uploaded twice'
);

create function pg_temp.find_duplicate_error_detail() returns text language plpgsql as $$
declare
  v_detail text;
begin
  perform public.register_document_upload(
    'Copy.pdf', repeat('a', 64), 'application/pdf', 1000, 'pdf', null);
  return null;
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return v_detail;
end $$;

select is(
  pg_temp.find_duplicate_error_detail(),
  (select document_id::text from first_upload),
  'a duplicate names the document that already holds the file'
);

select throws_ok(
  $$select * from public.register_document_upload(
      'Bad.pdf', repeat('b', 64), 'application/pdf', 1000, '../x', null)$$,
  'P0001',
  'UNSUPPORTED_FILE_TYPE',
  'a file extension can''t smuggle a path'
);

select throws_ok(
  $$select * from public.register_document_upload(
      'Tool.exe', repeat('b', 64), 'application/x-msdownload', 1000, 'exe', null)$$,
  'P0001',
  'UNSUPPORTED_FILE_TYPE',
  'calling the function directly can''t register an unsupported type'
);

select throws_ok(
  $$select * from public.register_document_upload(
      'Big.pdf', repeat('b', 64), 'application/pdf', 21 * 1024 * 1024, 'pdf', null)$$,
  'P0001',
  'FILE_TOO_LARGE',
  'calling the function directly can''t register a file over the size limit'
);

select lives_ok(
  format(
    $$insert into storage.objects (bucket_id, name) values ('documents', %L)$$,
    (select storage_path from first_upload)
  ),
  'the file can be uploaded to the registered path'
);

select ok(
  public.mark_document_upload_complete((select version_id from first_upload)),
  'completing the upload releases the job'
);

select ok(
  not public.mark_document_upload_complete((select version_id from first_upload)),
  'an upload can only be completed once'
);

create temporary table second_version on commit drop as
select * from public.register_document_upload(
  'Policy v2.pdf', repeat('c', 64), 'application/pdf', 1000, 'pdf',
  (select document_id from first_upload)
);

select is(
  (select version_number from second_version),
  2,
  'replacing a document creates the next version'
);

select is(
  (select status from public.document_versions where id = (select version_id from first_upload)),
  'cancelled',
  'a newer upload cancels the version that was still waiting'
);

create temporary table abandoned_upload on commit drop as
select * from public.register_document_upload(
  'Abandoned.pdf', repeat('d', 64), 'application/pdf', 1000, 'pdf', null
);
select public.cancel_document_upload((select version_id from abandoned_upload));

select is(
  (select count(*) from public.documents where id = (select document_id from abandoned_upload)),
  0::bigint,
  'cancelling an upload whose file never arrived removes its document'
);

select throws_ok(
  $$select * from public.register_document_upload(
      'Huge.pdf', repeat('e', 64), 'application/pdf', 300 * 1024 * 1024, 'pdf', null)$$,
  'P0001',
  'FILE_TOO_LARGE',
  'a single file can''t exceed the upload size limit'
);

-- User B ----------------------------------------------------------------------------------

set local request.jwt.claim.sub to 'bbbbbbbb-0000-4000-8000-000000000002';

select throws_ok(
  format(
    $$select * from public.register_document_upload(
        'Hijack.pdf', repeat('f', 64), 'application/pdf', 1000, 'pdf', %L)$$,
    (select document_id from first_upload)
  ),
  'P0001',
  'DOCUMENT_NOT_FOUND',
  'user B can''t add a version to user A''s document'
);

select ok(
  not public.mark_document_upload_complete((select version_id from second_version)),
  'user B can''t complete user A''s upload'
);

select lives_ok(
  format($$select public.cancel_document_upload(%L)$$, (select version_id from second_version)),
  'user B''s attempt to cancel user A''s upload is a no-op'
);

reset role;

select is(
  (select count(*) from public.document_versions where id = (select version_id from second_version)),
  1::bigint,
  'user A''s pending version survives user B''s cancel attempt'
);

select * from finish();
rollback;
