-- Supabase grants table privileges to anon and authenticated by default. Anonymous visitors get
-- nothing; signed-in users may only read rows that the worker or security-definer functions own,
-- so a user cannot plant chunks, flip version status or reset their own usage counters.

revoke all on public.documents, public.document_versions, public.chunks, public.ingestion_jobs,
  public.chats, public.messages, public.usage_counters from anon;

revoke insert, update, delete on public.document_versions, public.chunks, public.ingestion_jobs,
  public.usage_counters from authenticated;

-- TRUNCATE ignores RLS, and REFERENCES / TRIGGER are never needed by clients.
revoke truncate, references, trigger on public.documents, public.document_versions, public.chunks,
  public.ingestion_jobs, public.chats, public.messages, public.usage_counters from authenticated;
