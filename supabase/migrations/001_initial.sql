-- Productivity Hub — initial schema
-- All tables are user-scoped with Row Level Security.

-- ============ Extensions ============
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ============ Updated-at trigger ============
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============ Notes ============
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  tags text[] not null default '{}',
  pinned boolean not null default false,
  color text,
  trashed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notes_user_idx on public.notes (user_id, updated_at desc);
create index notes_trashed_idx on public.notes (user_id, trashed_at);
create index notes_title_trgm on public.notes using gin (title gin_trgm_ops);
create index notes_tags_gin on public.notes using gin (tags);

alter table public.notes enable row level security;
create policy "notes_owner_select" on public.notes for select using (user_id = auth.uid());
create policy "notes_owner_insert" on public.notes for insert with check (user_id = auth.uid());
create policy "notes_owner_update" on public.notes for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notes_owner_delete" on public.notes for delete using (user_id = auth.uid());

create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

-- ============ Projects (dev/staging + credentials) ============
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  url text,
  staging_url text,
  username text,
  password_enc text,
  status text not null default 'active' check (status in ('active','staging','dev','archived')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_user_idx on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;
create policy "projects_owner_select" on public.projects for select using (user_id = auth.uid());
create policy "projects_owner_insert" on public.projects for insert with check (user_id = auth.uid());
create policy "projects_owner_update" on public.projects for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "projects_owner_delete" on public.projects for delete using (user_id = auth.uid());

create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

-- ============ Integrations (proxy connections) ============
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('slack','google','github','vercel')),
  name text not null,
  base_url text not null,
  token_enc text,
  enabled boolean not null default true,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

alter table public.integrations enable row level security;
create policy "integrations_owner_select" on public.integrations for select using (user_id = auth.uid());
create policy "integrations_owner_insert" on public.integrations for insert with check (user_id = auth.uid());
create policy "integrations_owner_update" on public.integrations for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "integrations_owner_delete" on public.integrations for delete using (user_id = auth.uid());

create trigger integrations_set_updated_at before update on public.integrations
  for each row execute function public.set_updated_at();

-- ============ Slack messages ============
create table public.slack_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id text not null,
  channel_name text,
  sender text,
  text text not null default '',
  ts text not null,
  permalink text,
  is_mention boolean not null default false,
  received_at timestamptz not null default now(),
  unique (user_id, channel_id, ts)
);

create index slack_messages_user_idx on public.slack_messages (user_id, received_at desc);
create index slack_messages_channel_idx on public.slack_messages (user_id, channel_id, received_at desc);

alter table public.slack_messages enable row level security;
create policy "slack_owner_select" on public.slack_messages for select using (user_id = auth.uid());
create policy "slack_owner_insert" on public.slack_messages for insert with check (user_id = auth.uid());
create policy "slack_owner_update" on public.slack_messages for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "slack_owner_delete" on public.slack_messages for delete using (user_id = auth.uid());

-- ============ Gmail messages ============
create table public.gmail_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id text not null,
  thread_id text,
  "from" text,
  "to" text,
  subject text not null default '',
  snippet text,
  body text,
  labels text[] not null default '{}',
  is_read boolean not null default false,
  internal_date timestamptz not null default now(),
  unique (user_id, message_id)
);

create index gmail_user_idx on public.gmail_messages (user_id, internal_date desc);
create index gmail_unread_idx on public.gmail_messages (user_id, is_read) where is_read = false;

alter table public.gmail_messages enable row level security;
create policy "gmail_owner_select" on public.gmail_messages for select using (user_id = auth.uid());
create policy "gmail_owner_insert" on public.gmail_messages for insert with check (user_id = auth.uid());
create policy "gmail_owner_update" on public.gmail_messages for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "gmail_owner_delete" on public.gmail_messages for delete using (user_id = auth.uid());

-- ============ Drive / Docs files ============
create table public.drive_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_id text not null,
  name text not null,
  mime_type text,
  size bigint,
  modified_at timestamptz,
  web_view_link text,
  parents text[] not null default '{}',
  unique (user_id, file_id)
);

create index drive_user_idx on public.drive_files (user_id, modified_at desc);
create index drive_name_trgm on public.drive_files using gin (name gin_trgm_ops);

alter table public.drive_files enable row level security;
create policy "drive_owner_select" on public.drive_files for select using (user_id = auth.uid());
create policy "drive_owner_insert" on public.drive_files for insert with check (user_id = auth.uid());
create policy "drive_owner_update" on public.drive_files for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "drive_owner_delete" on public.drive_files for delete using (user_id = auth.uid());

-- ============ Google Calendar events ============
create table public.google_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null,
  calendar_id text not null default 'primary',
  summary text not null default '',
  description text,
  start_at timestamptz,
  end_at timestamptz,
  location text,
  html_link text,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, calendar_id, event_id)
);

create index events_user_idx on public.google_events (user_id, start_at);
create index events_end_idx on public.google_events (user_id, end_at);

alter table public.google_events enable row level security;
create policy "events_owner_select" on public.google_events for select using (user_id = auth.uid());
create policy "events_owner_insert" on public.google_events for insert with check (user_id = auth.uid());
create policy "events_owner_update" on public.google_events for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "events_owner_delete" on public.google_events for delete using (user_id = auth.uid());

create trigger events_set_updated_at before update on public.google_events
  for each row execute function public.set_updated_at();

-- ============ Sync state (proxy cursors / push channels) ============
create table public.sync_state (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('slack','google','github','vercel')),
  key text not null default 'default',
  value jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, provider, key)
);

alter table public.sync_state enable row level security;
create policy "sync_owner_select" on public.sync_state for select using (user_id = auth.uid());
create policy "sync_owner_insert" on public.sync_state for insert with check (user_id = auth.uid());
create policy "sync_owner_update" on public.sync_state for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "sync_owner_delete" on public.sync_state for delete using (user_id = auth.uid());

-- ============ Realtime publication ============
alter publication supabase_realtime add table public.notes;
alter publication supabase_realtime add table public.projects;
alter publication supabase_realtime add table public.integrations;
alter publication supabase_realtime add table public.slack_messages;
alter publication supabase_realtime add table public.gmail_messages;
alter publication supabase_realtime add table public.drive_files;
alter publication supabase_realtime add table public.google_events;
alter publication supabase_realtime add table public.sync_state;
