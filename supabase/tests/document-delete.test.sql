-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000011', 'deleter-a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000012', 'deleter-b@example.test');

set local role authenticated;
set local request.jwt.claim.sub to 'aaaaaaaa-0000-4000-8000-000000000011';

create temporary table owned_upload on commit drop as
select * from public.register_document_upload(
  'Policy.pdf', repeat('c', 64), 'application/pdf', 1000, 'pdf', null
);

set local request.jwt.claim.sub to 'bbbbbbbb-0000-4000-8000-000000000012';
select throws_ok(
  format('select public.delete_owned_document(%L)', (select document_id from owned_upload)),
  'P0001',
  'DOCUMENT_NOT_FOUND',
  'another user cannot delete the document and is told it does not exist'
);

set local request.jwt.claim.sub to 'aaaaaaaa-0000-4000-8000-000000000011';
select is(
  (select count(*)::int from public.documents where id = (select document_id from owned_upload)),
  1,
  'the owner still sees the document after the other user''s attempt'
);

select lives_ok(
  format('select public.delete_owned_document(%L)', (select document_id from owned_upload)),
  'the owner can delete their own document'
);

select is(
  (select count(*)::int from public.documents where id = (select document_id from owned_upload)),
  0,
  'the document is gone for its owner'
);

select * from finish();
rollback;
