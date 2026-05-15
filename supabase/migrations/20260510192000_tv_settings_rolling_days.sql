-- Rolling date windows for TV dashboards.

alter table public.tv_dashboard_settings
  add column if not exists rolling_days integer null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tv_dashboard_settings_rolling_days_check'
  ) then
    alter table public.tv_dashboard_settings
      add constraint tv_dashboard_settings_rolling_days_check
      check (rolling_days is null or rolling_days in (7, 30, 60, 90, 120));
  end if;
end $$;
