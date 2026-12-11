-- Version detection: each indexed version stores a MinHash sketch of its text, and a document may record
-- the user's decision about the earlier document it looked like a new version of.
alter table public.document_versions add column if not exists minhash_signature integer[];

alter table public.documents
  add column if not exists kept_separate_from uuid[] not null default '{}',
  add column if not exists superseded_by_document_id uuid references public.documents (id) on delete set null;

-- Written by the ingestion worker under the job's claim, like the trust report.
create or replace function public.save_version_signature(
  p_version_id uuid,
  p_user_id uuid,
  p_attempt integer,
  p_signature integer[]
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  perform public.assert_version_claim(p_version_id, p_user_id, p_attempt);
  update public.document_versions set minhash_signature = p_signature where id = p_version_id;
end;
$$;

revoke execute on function public.save_version_signature(uuid, uuid, integer, integer[])
  from public, anon, authenticated;
grant execute on function public.save_version_signature(uuid, uuid, integer, integer[]) to service_role;

-- "Keep both": the newer document is no longer offered the older one.
create or replace function public.keep_documents_separate(p_document_id uuid, p_previous_document_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.assert_owned_document_pair(p_document_id, p_previous_document_id);
  update public.documents
  set kept_separate_from = case
    when p_previous_document_id = any (kept_separate_from) then kept_separate_from
    else array_append(kept_separate_from, p_previous_document_id)
  end
  where id = p_document_id and user_id = auth.uid();
end;
$$;

-- "Replace": the older document stops being searchable, and records the newer one that replaced it.
create or replace function public.replace_previous_document(p_document_id uuid, p_previous_document_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.assert_owned_document_pair(p_document_id, p_previous_document_id);
  update public.document_versions
  set is_active = false
  where document_id = p_previous_document_id and user_id = auth.uid() and is_active;
  update public.documents
  set superseded_by_document_id = p_document_id
  where id = p_previous_document_id and user_id = auth.uid();
end;
$$;

-- Both documents must be the caller's and different; anything else gets the same answer as a missing document.
create or replace function public.assert_owned_document_pair(p_document_id uuid, p_previous_document_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;
  if p_document_id = p_previous_document_id or (
    select count(*) from public.documents d
    where d.user_id = auth.uid() and d.id in (p_document_id, p_previous_document_id)
  ) <> 2 then
    raise exception using errcode = 'P0001', message = 'DOCUMENT_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.keep_documents_separate(uuid, uuid) from public, anon;
revoke all on function public.replace_previous_document(uuid, uuid) from public, anon;
revoke all on function public.assert_owned_document_pair(uuid, uuid) from public, anon, authenticated;
grant execute on function public.keep_documents_separate(uuid, uuid) to authenticated;
grant execute on function public.replace_previous_document(uuid, uuid) to authenticated;
