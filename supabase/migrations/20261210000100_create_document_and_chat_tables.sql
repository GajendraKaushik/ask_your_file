-- Core tables. Every table carries user_id so each RLS policy is one indexed equality check.
-- Composite foreign keys tie each child row's user_id to its parent's, so even a buggy
-- service-role writer cannot attach a row to another user's document, version or chat.

create extension if not exists vector with schema extensions;

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 255),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists documents_user_id_idx on public.documents (user_id);

create table if not exists public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version_number integer not null check (version_number > 0),
  storage_path text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0),
  page_count integer check (page_count >= 0),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'ready', 'failed', 'superseded', 'cancelled')),
  failure_code text,
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  is_active boolean not null default false check (not is_active or status = 'ready'),
  trust_report jsonb,
  change_summary jsonb,
  created_at timestamptz not null default now(),
  unique (document_id, version_number),
  unique (storage_path),
  unique (id, user_id),
  unique (id, document_id, user_id),
  foreign key (document_id, user_id) references public.documents (id, user_id) on delete cascade
);

-- At most one searchable version per document.
create unique index if not exists document_versions_one_active_per_document
  on public.document_versions (document_id) where is_active;
create index if not exists document_versions_user_id_sha256_idx
  on public.document_versions (user_id, sha256);

create table if not exists public.chunks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  document_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_chunk_id uuid,
  chunk_index integer not null check (chunk_index >= 0),
  kind text not null check (kind in ('text', 'table', 'table_row')),
  content text not null check (char_length(content) > 0),
  heading_path text not null default '',
  page_start integer not null check (page_start > 0),
  page_end integer not null check (page_end >= page_start),
  spans jsonb not null default '[]'::jsonb,
  embedding extensions.vector(384) not null,
  fts tsvector generated always as (to_tsvector('english', heading_path || ' ' || content)) stored,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (version_id, document_id, user_id)
    references public.document_versions (id, document_id, user_id) on delete cascade,
  foreign key (parent_chunk_id, user_id) references public.chunks (id, user_id) on delete cascade
);

create index if not exists chunks_user_id_idx on public.chunks (user_id);
create index if not exists chunks_version_id_idx on public.chunks (version_id);
create index if not exists chunks_fts_idx on public.chunks using gin (fts);

create table if not exists public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'queued'
    check (status in ('awaiting_upload', 'queued', 'processing', 'done', 'failed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (version_id, user_id) references public.document_versions (id, user_id) on delete cascade
);

create index if not exists ingestion_jobs_claimable_idx
  on public.ingestion_jobs (run_after) where status = 'queued';

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'New chat' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists chats_user_id_created_at_idx on public.chats (user_id, created_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  answer jsonb,
  cited_document_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (chat_id, user_id) references public.chats (id, user_id) on delete cascade
);

create index if not exists messages_chat_id_created_at_idx on public.messages (chat_id, created_at);
create index if not exists messages_cited_document_ids_idx on public.messages using gin (cited_document_ids);

create table if not exists public.usage_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_day date not null,
  questions integer not null default 0 check (questions >= 0),
  uploads integer not null default 0 check (uploads >= 0),
  primary key (user_id, usage_day)
);
