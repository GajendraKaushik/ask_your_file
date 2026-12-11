-- Deletes one of the caller's documents. The signed-in role has no direct DELETE on documents, so the
-- owner check lives here. A document that belongs to someone else gets the same answer as one that
-- does not exist.
create or replace function public.delete_owned_document(p_document_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;

  delete from public.documents d
  where d.id = p_document_id and d.user_id = auth.uid();
  if not found then
    raise exception using errcode = 'P0001', message = 'DOCUMENT_NOT_FOUND';
  end if;
end;
$$;

revoke all on function public.delete_owned_document(uuid) from public;
grant execute on function public.delete_owned_document(uuid) to authenticated;
