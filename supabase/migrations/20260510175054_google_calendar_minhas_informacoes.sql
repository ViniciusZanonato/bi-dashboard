alter table public.profiles
  add column if not exists pipefy_responsible_aliases text[] not null default '{}';

comment on column public.profiles.pipefy_responsible_aliases is
  'Fallback opcional para nomes usados nos campos de responsável do Pipefy quando email ainda não estiver sincronizado.';

alter table public.pipefy_leads_extensao
  add column if not exists responsavel_sdr_email text null,
  add column if not exists responsavel_closer_email text null;

alter table public.pipefy_leads_vestibular
  add column if not exists responsavel_email text null;

create index if not exists pipefy_leads_extensao_responsavel_sdr_email_idx
  on public.pipefy_leads_extensao (lower(responsavel_sdr_email));

create index if not exists pipefy_leads_extensao_responsavel_closer_email_idx
  on public.pipefy_leads_extensao (lower(responsavel_closer_email));

create index if not exists pipefy_leads_vestibular_responsavel_email_idx
  on public.pipefy_leads_vestibular (lower(responsavel_email));

alter table public.user_integrations
  drop constraint if exists user_integrations_service_check;

alter table public.user_integrations
  add constraint user_integrations_service_check
  check (service = any (array['meta'::text, 'make'::text, 'pipefy'::text, 'google_calendar'::text]));

create unique index if not exists user_integrations_user_service_unique
  on public.user_integrations (user_id, service);
