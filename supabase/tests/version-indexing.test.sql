-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email) values
  ('cccccccc-0000-4000-8000-000000000001', 'idx@example.test'),
  ('cccccccc-0000-4000-8000-000000000002', 'other@example.test');
insert into public.documents (id, user_id, title) values
  ('c0000000-0000-4000-8000-00000000000d', 'cccccccc-0000-4000-8000-000000000001', 'Indexing');
insert into public.document_versions
  (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size,
   status, is_active)
values
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-00000000000d',
   'cccccccc-0000-4000-8000-000000000001', 1, 'cccccccc-0000-4000-8000-000000000001/d/v1.pdf',
   repeat('a', 64), 'application/pdf', 100, 'ready', true),
  ('c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-00000000000d',
   'cccccccc-0000-4000-8000-000000000001', 2, 'cccccccc-0000-4000-8000-000000000001/d/v2.pdf',
   repeat('b', 64), 'application/pdf', 100, 'processing', false),
  ('c1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-00000000000d',
   'cccccccc-0000-4000-8000-000000000001', 3, 'cccccccc-0000-4000-8000-000000000001/d/v3.pdf',
   repeat('c', 64), 'application/pdf', 100, 'cancelled', false),
  ('c1000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-00000000000d',
   'cccccccc-0000-4000-8000-000000000001', 4, 'cccccccc-0000-4000-8000-000000000001/d/v4.pdf',
   repeat('d', 64), 'application/pdf', 100, 'processing', false);
insert into public.ingestion_jobs (id, version_id, user_id, status, attempts) values
  ('c6000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000001', 'done', 1),
  ('c6000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000002',
   'cccccccc-0000-4000-8000-000000000001', 'processing', 1),
  ('c6000000-0000-4000-8000-000000000004', 'c1000000-0000-4000-8000-000000000004',
   'cccccccc-0000-4000-8000-000000000001', 'processing', 1);
insert into public.chunks
  (id, version_id, document_id, user_id, chunk_index, kind, content, page_start, page_end,
   embedding)
values
  ('c5000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001',
   'c0000000-0000-4000-8000-00000000000d', 'cccccccc-0000-4000-8000-000000000001', 0, 'text',
   'old text', 1, 1, ('[' || repeat('0,', 383) || '0]')::extensions.vector),
  ('c5000000-0000-4000-8000-000000000002', 'c1000000-0000-4000-8000-000000000002',
   'c0000000-0000-4000-8000-00000000000d', 'cccccccc-0000-4000-8000-000000000001', 0, 'text',
   'partial text from a crashed attempt', 1, 1, ('[' || repeat('0,', 383) || '0]')::extensions.vector),
  ('c5000000-0000-4000-8000-000000000003', 'c1000000-0000-4000-8000-000000000003',
   'c0000000-0000-4000-8000-00000000000d', 'cccccccc-0000-4000-8000-000000000001', 0, 'text',
   'cancelled text', 1, 1, ('[' || repeat('0,', 383) || '0]')::extensions.vector);

create function pg_temp.sample_rows() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'id', 'c5000000-0000-4000-8000-0000000000a1',
    'parent_chunk_id', null,
    'chunk_index', 5,
    'kind', 'text',
    'content', 'new text',
    'heading_path', 'Refunds',
    'page_start', 1,
    'page_end', 1,
    'spans', '[]'::jsonb,
    'embedding', '[' || repeat('0,', 383) || '0]'
  ))
$$;

select throws_ok(
  $$ select public.save_version_chunks('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 2, pg_temp.sample_rows()) $$,
  'P0001', 'CLAIM_LOST', 'a worker whose attempt lost the claim cannot save chunks');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000002'), 1::bigint,
  'a refused save writes nothing');
select lives_ok(
  $$ select public.save_version_chunks('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 1, pg_temp.sample_rows()) $$,
  'the claim holder can save its chunks');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000002'), 2::bigint,
  'the saved chunk is added to the version');

select lives_ok(
  $$ select public.discard_version_chunks('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 2) $$,
  'a fenced-out discard does not fail');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000002'), 2::bigint,
  'a fenced-out discard deletes nothing');
select lives_ok(
  $$ select public.discard_version_chunks('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 1) $$,
  'the claim holder can discard its version chunks');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000002'), 0::bigint,
  'the claim holder discards every chunk of the version, including a crashed attempt');
select lives_ok(
  $$ select public.save_version_chunks('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 1, pg_temp.sample_rows()) $$,
  'chunks are saved again after the discard');

select throws_ok(
  $$ select public.activate_document_version('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 2) $$,
  'P0001', 'CLAIM_LOST', 'a fenced-out attempt cannot activate the version');
select is((select is_active from public.document_versions
           where id = 'c1000000-0000-4000-8000-000000000001'), true,
  'a refused activation leaves the previous version active');
select lives_ok(
  $$ select public.activate_document_version('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 1) $$,
  'the claim holder activates the version');
select is((select status from public.document_versions
           where id = 'c1000000-0000-4000-8000-000000000002'), 'ready',
  'the activated version becomes ready');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000001'), 1::bigint,
  'the version it replaces keeps its chunks, so changes can be compared');

select throws_ok(
  $$ select public.activate_document_version('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 1) $$,
  'P0001', 'CLAIM_LOST', 'a ready version cannot be activated again');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000002'), 1::bigint,
  're-activating a ready version does not wipe its chunks');
select lives_ok(
  $$ select public.discard_version_chunks('c1000000-0000-4000-8000-000000000002',
       'cccccccc-0000-4000-8000-000000000001', 1) $$,
  'discarding after activation does not fail');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000002'), 1::bigint,
  'discarding after activation keeps the active chunks');

select lives_ok(
  $$ select public.discard_version_chunks('c1000000-0000-4000-8000-000000000003',
       'cccccccc-0000-4000-8000-000000000001', 1) $$,
  'discarding a cancelled version does not fail');
select is((select count(*) from public.chunks
           where version_id = 'c1000000-0000-4000-8000-000000000003'), 0::bigint,
  'a cancelled version has its chunks discarded');

select throws_ok(
  $$ select public.activate_document_version('c1000000-0000-4000-8000-000000000004',
       'cccccccc-0000-4000-8000-000000000001', 1) $$,
  'P0001', 'VERSION_HAS_NO_CHUNKS', 'a processing version with no chunks is not activated');
select throws_ok(
  $$ select public.save_version_chunks('c1000000-0000-4000-8000-000000000004',
       'cccccccc-0000-4000-8000-000000000002', 1, pg_temp.sample_rows()) $$,
  'P0001', 'CLAIM_LOST', 'another user cannot save chunks into the version');

select * from finish();
rollback;
