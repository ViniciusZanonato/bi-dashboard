create table if not exists public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  enabled boolean not null default true,
  disabled_reason text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists web_push_subscriptions_user_enabled_idx
  on public.web_push_subscriptions (user_id, enabled);

create table if not exists public.contract_attachment_state (
  card_id text primary key,
  pipe_id text,
  lead_title text,
  contract_url text,
  contract_value_hash text,
  first_notified_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contract_attachment_state_hash_idx
  on public.contract_attachment_state (contract_value_hash);

create table if not exists public.contract_notification_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  card_id text not null,
  contract_value_hash text,
  lead_title text,
  contract_url text,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists contract_notification_events_created_idx
  on public.contract_notification_events (created_at desc);

alter table public.web_push_subscriptions enable row level security;
alter table public.contract_attachment_state enable row level security;
alter table public.contract_notification_events enable row level security;

