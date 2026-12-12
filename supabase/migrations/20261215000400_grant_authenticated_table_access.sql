-- Signed-in users read their own rows through row-level security, which also needs table privileges.
-- Hosted projects did not grant these by default, so the document list and uploads failed with
-- "permission denied for table document_versions". Writes to documents and versions stay with
-- security-definer functions, and ingestion_jobs stays unreadable to signed-in users.
grant select on public.documents, public.document_versions, public.chunks, public.usage_counters,
  public.chats, public.messages to authenticated;
grant insert, update, delete on public.chats to authenticated;
grant insert, delete on public.messages to authenticated;
grant update (title) on public.documents to authenticated;
