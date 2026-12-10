-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'owner-b@example.test');

insert into public.documents (id, user_id, title) values
  ('a0000000-0000-4000-8000-00000000000d', 'aaaaaaaa-0000-4000-8000-000000000001', 'A policy'),
  ('b0000000-0000-4000-8000-00000000000d', 'bbbbbbbb-0000-4000-8000-000000000002', 'B contract');

insert into public.document_versions
  (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size, status, is_active)
values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 1, 'aaaaaaaa-0000-4000-8000-000000000001/a/v1.pdf',
   repeat('a', 64), 'application/pdf', 10, 'superseded', false),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 2, 'aaaaaaaa-0000-4000-8000-000000000001/a/v2.pdf',
   repeat('b', 64), 'application/pdf', 10, 'ready', true),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000d',
   'bbbbbbbb-0000-4000-8000-000000000002', 1, 'bbbbbbbb-0000-4000-8000-000000000002/b/v1.pdf',
   repeat('c', 64), 'application/pdf', 10, 'ready', true);

insert into public.chunks
  (version_id, document_id, user_id, chunk_index, kind, content, page_start, page_end, embedding)
select v.version_id::uuid, v.document_id::uuid, v.user_id::uuid, v.chunk_index, 'text', v.content, 1, 1,
  array_fill(0.01::real, array[384])::extensions.vector
from (values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 0, 'refund period is fourteen days'),
  ('a2000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000d',
   'aaaaaaaa-0000-4000-8000-000000000001', 0, 'refund period is thirty days'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000d',
   'bbbbbbbb-0000-4000-8000-000000000002', 0, 'confidential refund clause for B')
) as v (version_id, document_id, user_id, chunk_index, content);

insert into public.documents (id, user_id, title) values
  ('b4000000-0000-4000-8000-00000000000d', 'bbbbbbbb-0000-4000-8000-000000000002', 'B upload');
insert into public.document_versions
  (id, document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size)
values
  ('b4100000-0000-4000-8000-000000000001', 'b4000000-0000-4000-8000-00000000000d',
   'bbbbbbbb-0000-4000-8000-000000000002', 1, 'bbbbbbbb-0000-4000-8000-000000000002/b4/v1.pdf',
   repeat('e', 64), 'application/pdf', 10);

insert into public.chats (id, user_id) values
  ('a3000000-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001');

-- Privileges ------------------------------------------------------------------------------

select ok(
  not has_table_privilege('anon', 'public.documents', 'select'),
  'anonymous visitors cannot read documents'
);

select ok(
  not exists (
    select 1
    from unnest(array['documents', 'document_versions', 'chunks', 'ingestion_jobs', 'chats',
                      'messages', 'usage_counters']) as t (table_name)
    where has_table_privilege('authenticated', 'public.' || t.table_name, 'truncate')
  ),
  'signed-in users cannot truncate any table'
);

select ok(
  not has_table_privilege('authenticated', 'public.chunks', 'insert')
  and not has_table_privilege('authenticated', 'public.document_versions', 'update')
  and not has_table_privilege('authenticated', 'public.usage_counters', 'insert'),
  'signed-in users cannot write chunks, versions or usage counters'
);

select ok(
  not has_table_privilege('authenticated', 'public.documents', 'insert'),
  'documents are only created through the upload function'
);

select ok(
  not has_table_privilege('authenticated', 'public.ingestion_jobs', 'select'),
  'ingestion jobs and their error text are worker-only'
);

select ok(
  not has_table_privilege('authenticated', 'public.messages', 'update'),
  'stored messages cannot be rewritten'
);

-- Ownership integrity (service-role writes) -----------------------------------------------

select throws_ok(
  $$insert into public.document_versions
      (document_id, user_id, version_number, storage_path, sha256, mime_type, byte_size)
    values ('a0000000-0000-4000-8000-00000000000d', 'bbbbbbbb-0000-4000-8000-000000000002', 9,
            'x/forged.pdf', repeat('d', 64), 'application/pdf', 10)$$,
  '23503',
  null,
  'a version cannot belong to a different user than its document'
);

select throws_ok(
  $$insert into public.chunks
      (version_id, document_id, user_id, chunk_index, kind, content, page_start, page_end, embedding)
    values ('a2000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-00000000000d',
            'aaaaaaaa-0000-4000-8000-000000000001', 5, 'text', 'x', 1, 1,
            array_fill(0.01::real, array[384])::extensions.vector)$$,
  '23503',
  null,
  'a chunk cannot point at a document other than its version''s'
);

select throws_ok(
  $$update public.document_versions set is_active = true, status = 'failed'
    where id = 'b1000000-0000-4000-8000-000000000001'$$,
  '23514',
  null,
  'only a ready version can be active'
);

-- Acting as user B --------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claim.sub to 'bbbbbbbb-0000-4000-8000-000000000002';

select is(
  (select count(*) from public.documents where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  0::bigint,
  'user B cannot see user A''s documents'
);

select is(
  (select count(*) from public.chunks where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  0::bigint,
  'user B cannot see user A''s chunks'
);

select is(
  (select count(*)
   from public.search_chunks_hybrid(array_fill(0.01::real, array[384])::extensions.vector, 'refund', 20, null)
   where document_id = 'a0000000-0000-4000-8000-00000000000d'),
  0::bigint,
  'user B''s search never returns user A''s passages'
);

update public.documents set title = 'renamed by B'
where id = 'a0000000-0000-4000-8000-00000000000d';

select throws_ok(
  $$delete from public.documents where id = 'a0000000-0000-4000-8000-00000000000d'$$,
  '42501',
  null,
  'documents can''t be deleted directly; deletion goes through the deletion flow'
);

select throws_ok(
  $$insert into public.messages (chat_id, user_id, role, content)
    values ('a3000000-0000-4000-8000-0000000000c1', 'bbbbbbbb-0000-4000-8000-000000000002',
            'user', 'hello')$$,
  '23503',
  null,
  'user B cannot post into user A''s chat'
);

select throws_ok(
  $$insert into public.messages (chat_id, user_id, role, content)
    values ('a3000000-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001',
            'user', 'hello')$$,
  '42501',
  null,
  'user B cannot write a message as user A'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('documents', 'aaaaaaaa-0000-4000-8000-000000000001/a/v2.pdf')$$,
  '42501',
  null,
  'user B cannot upload into user A''s folder'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('documents', 'bbbbbbbb-0000-4000-8000-000000000002/unregistered/v1.pdf')$$,
  '42501',
  null,
  'uploads to paths without a registered queued version are refused'
);

select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('documents', 'bbbbbbbb-0000-4000-8000-000000000002/b4/v1.pdf')$$,
  'uploads to a registered queued version path in the user''s folder are accepted'
);

select lives_ok(
  $$select * from public.search_chunks_hybrid(array_fill(0.01::real, array[384])::extensions.vector, 'refund', -5, null)$$,
  'a negative result count is clamped instead of failing'
);

-- Acting as user A ------------------------------------------------------------------------

set local request.jwt.claim.sub to 'aaaaaaaa-0000-4000-8000-000000000001';

select is(
  (select title from public.documents where id = 'a0000000-0000-4000-8000-00000000000d'),
  'A policy',
  'user B''s update and delete did not touch user A''s document'
);

select is(
  (select string_agg(content, ' | ')
   from public.search_chunks_hybrid(array_fill(0.01::real, array[384])::extensions.vector, 'refund', 20, null)),
  'refund period is thirty days',
  'search returns only the active version of a document'
);

select is(
  (select count(*)
   from public.search_chunks_hybrid(
     array_fill(0.01::real, array[384])::extensions.vector, 'refund', 20, array['b0000000-0000-4000-8000-00000000000d'::uuid])),
  0::bigint,
  'filtering by another user''s document id returns nothing'
);

-- Account deletion ------------------------------------------------------------------------

reset role;
delete from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000001';

select is(
  (select count(*) from public.documents where user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
  + (select count(*) from public.chunks where user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
  + (select count(*) from public.chats where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  0::bigint,
  'deleting a user removes all of their rows'
);

select is(
  (select count(*) from public.documents where user_id = 'bbbbbbbb-0000-4000-8000-000000000002'),
  2::bigint,
  'deleting one user leaves other users untouched'
);

select * from finish();
rollback;
