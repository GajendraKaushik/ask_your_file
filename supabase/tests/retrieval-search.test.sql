-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('f1111111-0000-4000-8000-000000000001', 'search@example.test'),
  ('f2222222-0000-4000-8000-000000000002', 'other-search@example.test');
insert into public.documents (id, user_id, title) values
  ('f0000000-0000-4000-8000-00000000000a', 'f1111111-0000-4000-8000-000000000001', 'Contract'),
  ('f0000000-0000-4000-8000-00000000000b', 'f2222222-0000-4000-8000-000000000002', 'Their contract');
insert into public.document_versions
  (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size, status, is_active)
values
  ('f1000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-00000000000a',
   'f1111111-0000-4000-8000-000000000001', 1, 'f1111111-0000-4000-8000-000000000001/c/v1.pdf',
   repeat('a', 64), 'application/pdf', 100, 'ready', true),
  ('f1000000-0000-4000-8000-00000000000b', 'f0000000-0000-4000-8000-00000000000b',
   'f2222222-0000-4000-8000-000000000002', 1, 'f2222222-0000-4000-8000-000000000002/c/v1.pdf',
   repeat('b', 64), 'application/pdf', 100, 'ready', true),
  ('f1000000-0000-4000-8000-00000000000c', 'f0000000-0000-4000-8000-00000000000a',
   'f1111111-0000-4000-8000-000000000001', 2, 'f1111111-0000-4000-8000-000000000001/c/v2.pdf',
   repeat('c', 64), 'application/pdf', 100, 'superseded', false);
insert into public.chunks
  (id, version_id, document_id, user_id, chunk_index, kind, content, page_start, page_end, embedding)
values
  ('f5000000-0000-4000-8000-00000000000a', 'f1000000-0000-4000-8000-00000000000a',
   'f0000000-0000-4000-8000-00000000000a', 'f1111111-0000-4000-8000-000000000001', 0, 'text',
   'Clause 14.2(b) applies to refunds within 14 days.', 1, 1, ('[' || repeat('0,', 383) || '0]')::extensions.vector),
  ('f5000000-0000-4000-8000-00000000000b', 'f1000000-0000-4000-8000-00000000000b',
   'f0000000-0000-4000-8000-00000000000b', 'f2222222-0000-4000-8000-000000000002', 0, 'text',
   'Clause 14.2(b) applies to refunds within 14 days.', 1, 1, ('[' || repeat('0,', 383) || '0]')::extensions.vector),
  ('f5000000-0000-4000-8000-00000000000c', 'f1000000-0000-4000-8000-00000000000c',
   'f0000000-0000-4000-8000-00000000000a', 'f1111111-0000-4000-8000-000000000001', 0, 'text',
   'Clause 14.2(b) in the old version.', 1, 1, ('[' || repeat('0,', 383) || '0]')::extensions.vector);

set local role authenticated;
set local request.jwt.claim.sub to 'f1111111-0000-4000-8000-000000000001';

select isnt(
  (select keyword_rank from public.search_chunks_hybrid(
     ('[' || repeat('1,', 383) || '1]')::extensions.vector, 'clause 14.2(b)', 20, null)
   where chunk_id = 'f5000000-0000-4000-8000-00000000000a'),
  null::integer,
  'an exact clause identifier is found by full-text search');
select is(
  (select count(*) from public.search_chunks_hybrid(
     ('[' || repeat('1,', 383) || '1]')::extensions.vector, 'clause 14.2(b)', 20, null)
   where chunk_id = 'f5000000-0000-4000-8000-00000000000b'),
  0::bigint,
  'another user’s identical text is never returned');
select is(
  (select count(*) from public.search_chunks_hybrid(
     ('[' || repeat('1,', 383) || '1]')::extensions.vector, 'clause 14.2(b)', 20, null)
   where chunk_id = 'f5000000-0000-4000-8000-00000000000c'),
  0::bigint,
  'a superseded version is never searched');

select is(
  (select count(*) from public.search_chunks_hybrid(
     ('[' || repeat('1,', 383) || '1]')::extensions.vector, 'clause 14.2(b)', 20,
     array['f0000000-0000-4000-8000-0000000000ff']::uuid[])),
  0::bigint,
  'a filter naming a deleted or unknown document matches nothing and does not error');
select is(
  (select count(*) from public.search_chunks_hybrid(
     ('[' || repeat('1,', 383) || '1]')::extensions.vector, 'clause 14.2(b)', 20, array[]::uuid[])),
  0::bigint,
  'an empty document filter matches nothing');
select isnt(
  (select keyword_rank from public.search_chunks_hybrid(
     ('[' || repeat('1,', 383) || '1]')::extensions.vector, 'clause 14.2(b)', 20,
     array['f0000000-0000-4000-8000-00000000000a']::uuid[])
   where chunk_id = 'f5000000-0000-4000-8000-00000000000a'),
  null::integer,
  'a filter naming an owned document still returns its chunks');

reset role;
select * from finish();
rollback;
