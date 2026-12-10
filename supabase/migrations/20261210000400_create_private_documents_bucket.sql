-- Private bucket; every object lives under a folder named with its owner's user id:
--   {user_id}/{document_id}/v{version_number}.{extension}

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  20971520, -- 20 MiB, must equal MAX_UPLOAD_BYTES in packages/shared/src/limits.ts
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown'
  ]
)
on conflict (id) do nothing;

drop policy if exists documents_bucket_owner_select on storage.objects;
create policy documents_bucket_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- A file may only be uploaded to a path the quota-checked upload function has already
-- registered for a queued version, so the Storage API can't be used to bypass upload limits.
drop policy if exists documents_bucket_owner_insert on storage.objects;
create policy documents_bucket_owner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.document_versions v
      where v.storage_path = name and v.user_id = (select auth.uid()) and v.status = 'queued'
    )
  );

drop policy if exists documents_bucket_owner_delete on storage.objects;
create policy documents_bucket_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
