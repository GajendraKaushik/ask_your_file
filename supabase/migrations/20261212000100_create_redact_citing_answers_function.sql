-- Replaces the answers that cited a deleted document, so no quote from it survives in chat history.
-- The signed-in role may not update messages directly, so the owner check lives here.
create or replace function public.redact_answers_citing_document(p_document_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_redacted integer;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;

  update public.messages m
  set answer = null,
      content = 'This answer cited a document that was deleted, so it was removed.',
      cited_document_ids = '{}'
  where m.user_id = auth.uid() and m.cited_document_ids @> array[p_document_id];
  get diagnostics v_redacted = row_count;
  return v_redacted;
end;
$$;

revoke all on function public.redact_answers_citing_document(uuid) from public, anon;
grant execute on function public.redact_answers_citing_document(uuid) to authenticated;
