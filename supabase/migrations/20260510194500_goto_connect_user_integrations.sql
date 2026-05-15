alter table public.user_integrations
  drop constraint if exists user_integrations_service_check;

alter table public.user_integrations
  add constraint user_integrations_service_check
  check (service = any (array[
    'meta'::text,
    'make'::text,
    'pipefy'::text,
    'google_calendar'::text,
    'goto_connect'::text
  ]));
