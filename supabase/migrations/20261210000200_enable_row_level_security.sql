-- Owner-only access on every user-data table. Policies are dropped first so the migration can be re-run.

alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.chunks enable row level security;
alter table public.ingestion_jobs enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;
alter table public.usage_counters enable row level security;

drop policy if exists documents_owner_all on public.documents;
create policy documents_owner_all on public.documents
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists chats_owner_all on public.chats;
create policy chats_owner_all on public.chats
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A message must belong to the caller and sit in one of the caller's chats.
drop policy if exists messages_owner_all on public.messages;
create policy messages_owner_all on public.messages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.chats c where c.id = chat_id and c.user_id = (select auth.uid())
    )
  );

-- Read-only for users: these rows are written by the ingestion worker or by
-- security-definer functions, never directly by a client.
drop policy if exists document_versions_owner_select on public.document_versions;
create policy document_versions_owner_select on public.document_versions
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists chunks_owner_select on public.chunks;
create policy chunks_owner_select on public.chunks
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists ingestion_jobs_owner_select on public.ingestion_jobs;
create policy ingestion_jobs_owner_select on public.ingestion_jobs
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists usage_counters_owner_select on public.usage_counters;
create policy usage_counters_owner_select on public.usage_counters
  for select to authenticated
  using (user_id = (select auth.uid()));
