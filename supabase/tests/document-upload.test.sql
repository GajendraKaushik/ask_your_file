-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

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
    $$insert into storage.objects (bucket_id, name, metadata)
      values ('documents', %L, '{"size": 1000}')$$,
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

select ok(
  not public.mark_document_upload_complete((select version_id from first_upload)),
  'an upload overtaken by a newer version can no longer be released'
);

-- A stored file whose write "failed" (timeout) keeps its version row, cancelled and counted.
create temporary table stored_then_cancelled on commit drop as
select * from public.register_document_upload(
  'Timed out.pdf', repeat('9', 64), 'application/pdf', 1000, 'pdf', null
);
insert into storage.objects (bucket_id, name)
values ('documents', (select storage_path from stored_then_cancelled));
select public.cancel_document_upload((select version_id from stored_then_cancelled));

select is(
  (select status from public.document_versions
   where id = (select version_id from stored_then_cancelled)),
  'cancelled',
  'cancelling after the file landed keeps the version so its bytes stay counted'
);

-- Replacing a document over and over can't grow storage past the cap: every stored file
-- counts at its real size, whatever its version's state, and the declared size is ignored.
create function pg_temp.replace_until_refused(p_document_id uuid) returns text
language plpgsql as $$
declare
  v_attempt integer;
  v_storage_path text;
begin
  for v_attempt in 1..20 loop
    select r.storage_path into v_storage_path
    from public.register_document_upload(
      'Again.pdf', lpad(to_hex(v_attempt), 64, 'f'), 'application/pdf', 1, 'pdf', p_document_id
    ) as r;
    insert into storage.objects (bucket_id, name, metadata)
    values ('documents', v_storage_path, jsonb_build_object('size', 20 * 1024 * 1024));
  end loop;
  return 'never refused';
exception when others then
  return sqlerrm;
end $$;

select is(
  pg_temp.replace_until_refused((select document_id from first_upload)),
  'STORAGE_LIMIT_REACHED',
  'repeated replacements are refused once stored files reach the storage cap'
);

create temporary table undersized_claim on commit drop as
select * from public.register_document_upload(
  'Liar.pdf', repeat('7', 64), 'application/pdf', 10, 'pdf', null
);

reset role;
insert into public.documents (user_id, title)
select 'aaaaaaaa-0000-4000-8000-000000000001', 'Filler ' || n from generate_series(1, 25) as n;
set local role authenticated;

select throws_ok(
  $$select * from public.register_document_upload(
      'One too many.pdf', repeat('8', 64), 'application/pdf', 10, 'pdf', null)$$,
  'P0001',
  'DOCUMENT_LIMIT_REACHED',
  'the per-user document cap is enforced'
);

select is(
  (select count(*) from public.documents
   where user_id = 'aaaaaaaa-0000-4000-8000-000000000001' and title = 'One too many.pdf'),
  0::bigint,
  'a refused upload leaves no document behind'
);

insert into storage.objects (bucket_id, name, metadata)
values ('documents', (select storage_path from undersized_claim), '{"size": 5000}');

select throws_ok(
  format(
    $$select public.mark_document_upload_complete(%L)$$,
    (select version_id from undersized_claim)
  ),
  'P0001',
  'VALIDATION_FAILED',
  'a file larger than its registered size is never released for processing'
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
