create table if not exists public.goto_users (
  account_key text not null,
  user_key text not null,
  user_id text,
  display_name text,
  primary_line_id text,
  primary_extension_number text,
  raw_json jsonb not null default '{}'::jsonb,
  synced_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now()),
  primary key (account_key, user_key)
);

create table if not exists public.goto_lines (
  line_id text primary key,
  account_key text not null,
  user_key text,
  user_id text,
  display_name text,
  extension_number text,
  organization_id text,
  organization_name text,
  is_primary boolean not null default false,
  region text,
  raw_json jsonb not null default '{}'::jsonb,
  synced_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.goto_phone_numbers (
  phone_number_id text primary key,
  account_key text not null,
  organization_id text,
  phone_number text,
  name text,
  route_to_id text,
  route_to_type text,
  status text,
  raw_json jsonb not null default '{}'::jsonb,
  synced_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.goto_operator_mappings (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  account_key text not null,
  goto_user_key text,
  goto_user_id text,
  line_id text,
  extension_number text,
  display_name text,
  sector text not null default 'all' check (sector = any (array['all'::text, 'extensao'::text, 'vestibular'::text])),
  active boolean not null default true,
  notes text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.goto_calls (
  conversation_space_id text primary key,
  account_key text not null,
  call_created timestamp with time zone not null,
  call_answered timestamp with time zone,
  call_ended timestamp with time zone,
  call_date date not null,
  duration_seconds integer not null default 0,
  direction text,
  call_initiator text,
  caller_outcome text,
  caller_name text,
  caller_number text,
  caller_type text,
  caller_line_id text,
  caller_user_id text,
  caller_user_key text,
  caller_extension_number text,
  primary_operator_name text,
  primary_line_id text,
  primary_user_id text,
  primary_user_key text,
  primary_extension_number text,
  primary_external_number text,
  participant_count integer not null default 0,
  participants_json jsonb not null default '[]'::jsonb,
  ai_sentiment text,
  ai_summary text,
  ai_topics_json jsonb not null default '[]'::jsonb,
  ai_flags_json jsonb not null default '[]'::jsonb,
  raw_summary_json jsonb not null default '{}'::jsonb,
  synced_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.goto_call_reports (
  conversation_space_id text primary key references public.goto_calls(conversation_space_id) on delete cascade,
  raw_report_json jsonb not null default '{}'::jsonb,
  fetched_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create table if not exists public.goto_sync_runs (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode = any (array['dry_run'::text, 'incremental'::text, 'backfill'::text, 'detail'::text])),
  status text not null check (status = any (array['success'::text, 'failure'::text, 'running'::text])),
  started_at timestamp with time zone not null default timezone('utc'::text, now()),
  finished_at timestamp with time zone,
  window_start timestamp with time zone,
  window_end timestamp with time zone,
  account_key text,
  pages_fetched integer not null default 0,
  calls_fetched integer not null default 0,
  calls_upserted integer not null default 0,
  users_upserted integer not null default 0,
  lines_upserted integer not null default 0,
  phone_numbers_upserted integer not null default 0,
  error_message text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists goto_calls_call_created_idx on public.goto_calls (call_created desc);
create index if not exists goto_calls_call_date_idx on public.goto_calls (call_date);
create index if not exists goto_calls_account_date_idx on public.goto_calls (account_key, call_date);
create index if not exists goto_calls_caller_user_key_idx on public.goto_calls (caller_user_key);
create index if not exists goto_calls_caller_line_id_idx on public.goto_calls (caller_line_id);
create index if not exists goto_calls_primary_user_key_idx on public.goto_calls (primary_user_key);
create index if not exists goto_calls_primary_line_id_idx on public.goto_calls (primary_line_id);
create index if not exists goto_calls_direction_idx on public.goto_calls (direction);
create index if not exists goto_operator_mappings_profile_idx on public.goto_operator_mappings (profile_id);
create index if not exists goto_operator_mappings_user_key_idx on public.goto_operator_mappings (account_key, goto_user_key) where active = true;
create index if not exists goto_operator_mappings_line_idx on public.goto_operator_mappings (account_key, line_id) where active = true;
create index if not exists goto_lines_user_key_idx on public.goto_lines (account_key, user_key);
create index if not exists goto_sync_runs_started_at_idx on public.goto_sync_runs (started_at desc);

alter table public.goto_users enable row level security;
alter table public.goto_lines enable row level security;
alter table public.goto_phone_numbers enable row level security;
alter table public.goto_operator_mappings enable row level security;
alter table public.goto_calls enable row level security;
alter table public.goto_call_reports enable row level security;
alter table public.goto_sync_runs enable row level security;

comment on table public.goto_calls is 'Historico persistente de chamadas concluidas GoTo Connect via Call Events Report summaries.';
comment on table public.goto_operator_mappings is 'Mapeamento editavel entre usuarios/linhas GoTo e perfis/setores do BI.';
