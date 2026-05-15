alter table public.tv_dashboard_settings
  add column if not exists ranking_excluded_keys text[] not null default '{}';

create or replace function public.broadcast_bi_site_dashboard_refresh()
returns trigger
language plpgsql
security definer
set search_path = public, realtime
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'schema', TG_TABLE_SCHEMA,
      'table', TG_TABLE_NAME,
      'operation', TG_OP
    ),
    'lead_change',
    'bi-site-pipefy-leads',
    false
  );

  return null;
end;
$$;

drop trigger if exists trg_broadcast_tv_dashboard_settings on public.tv_dashboard_settings;

create trigger trg_broadcast_tv_dashboard_settings
after insert or update or delete on public.tv_dashboard_settings
for each row execute function public.broadcast_bi_site_dashboard_refresh();
