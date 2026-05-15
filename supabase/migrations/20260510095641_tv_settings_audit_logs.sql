-- TV dashboard filtering settings and structured audit logs.

create table if not exists public.tv_dashboard_settings (
  scope text primary key check (scope in ('marketing', 'vestibular', 'extensao')),
  date_start date null,
  date_end date null,
  excluded_keys text[] not null default '{}',
  updated_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  constraint tv_dashboard_settings_valid_period check (
    date_start is null or date_end is null or date_start <= date_end
  )
);

alter table public.tv_dashboard_settings enable row level security;

insert into public.tv_dashboard_settings (scope)
values ('marketing'), ('vestibular'), ('extensao')
on conflict (scope) do nothing;

create table if not exists public.bi_audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default timezone('utc'::text, now()),
  actor_user_id uuid null references public.profiles(id) on delete set null,
  actor_email text null,
  actor_name text null,
  event_type text not null,
  event_area text not null,
  event_action text not null,
  status text not null check (status in ('success', 'failure', 'warning', 'info')),
  target_type text null,
  target_id text null,
  target_label text null,
  request_path text null,
  request_method text null,
  ip_address text null,
  user_agent text null,
  metadata jsonb not null default '{}'::jsonb,
  error_message text null
);

alter table public.bi_audit_logs enable row level security;

create index if not exists bi_audit_logs_created_at_idx on public.bi_audit_logs (created_at desc);
create index if not exists bi_audit_logs_actor_idx on public.bi_audit_logs (actor_user_id, created_at desc);
create index if not exists bi_audit_logs_event_idx on public.bi_audit_logs (event_area, event_action, created_at desc);
create index if not exists bi_audit_logs_target_idx on public.bi_audit_logs (target_type, target_id, created_at desc);
