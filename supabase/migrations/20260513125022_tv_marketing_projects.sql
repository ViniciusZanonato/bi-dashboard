create table if not exists public.tv_marketing_projects (
  id text primary key,
  name text not null,
  sector text not null default 'Vestibular',
  logo_url text not null default '',
  goal_leads integer not null default 0 check (goal_leads >= 0),
  date_start date null,
  date_end date null,
  campaign_keys text[] not null default '{}',
  campaign_matchers text[] not null default '{}',
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_by uuid null references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  constraint tv_marketing_projects_valid_period check (
    date_start is null or date_end is null or date_start <= date_end
  )
);

alter table public.tv_marketing_projects enable row level security;

create index if not exists tv_marketing_projects_active_sort_idx
  on public.tv_marketing_projects (active, sort_order, name);

insert into public.tv_marketing_projects (
  id,
  name,
  sector,
  logo_url,
  goal_leads,
  campaign_keys,
  campaign_matchers,
  active,
  sort_order
)
values
  (
    'startday',
    'STARTDAY',
    'Vestibular',
    '/logos/startday.png',
    0,
    array['STARTDAY','START_DAY','VESTDAY','VEST_DAY'],
    array['STARTDAY','START DAY','VESTDAY','VEST DAY'],
    true,
    10
  ),
  (
    'vestibular',
    'Vestibular',
    'Vestibular',
    '/logos/vestibular.png',
    0,
    array['VESTIBULAR','PROCESSO_SELETIVO','GRADUACAO','GRADUACAO'],
    array['vestibular','processo seletivo','graduacao','graduação'],
    true,
    20
  ),
  (
    'mba-business',
    'MBA Business',
    'Extensao',
    '/logos/mba-business.png',
    0,
    array['MBA','BUSINESS','MBA_BUSINESS','MBA_BUSINESS_INTUITION'],
    array['mba','business','mba business','mba business intuition'],
    true,
    30
  )
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketing-projects',
  'marketing-projects',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp','image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
