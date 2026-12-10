-- Supabase grants table privileges to anon and authenticated by default. Anonymous visitors get
-- nothing; signed-in users may only read rows that the worker or security-definer functions own,
-- so a user cannot plant chunks, flip version status or reset their own usage counters.

revoke all on public.documents, public.document_versions, public.chunks, public.ingestion_jobs,
  public.chats, public.messages, public.usage_counters from anon;

revoke insert, update, delete on public.document_versions, public.chunks, public.ingestion_jobs,
  public.usage_counters from authenticated;

revoke select on public.ingestion_jobs from authenticated;

-- Documents are created by the upload function (quota and caps checked there); users may only
-- rename them. Deletion stays with the owner because the deletion flow runs as the user.
revoke insert, update on public.documents from authenticated;
grant update (title) on public.documents to authenticated;

-- Assistant messages and redaction are written through the chat and deletion flows; users can
-- add or delete their own messages but never rewrite one after the fact.
revoke update on public.messages from authenticated;

-- TRUNCATE ignores RLS, and REFERENCES / TRIGGER are never needed by clients.
revoke truncate, references, trigger on public.documents, public.document_versions, public.chunks,
  public.ingestion_jobs, public.chats, public.messages, public.usage_counters from authenticated;
