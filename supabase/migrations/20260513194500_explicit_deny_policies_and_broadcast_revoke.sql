drop policy if exists bi_audit_logs_no_browser_access on public.bi_audit_logs;
create policy bi_audit_logs_no_browser_access
  on public.bi_audit_logs
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists contract_attachment_state_no_browser_access on public.contract_attachment_state;
create policy contract_attachment_state_no_browser_access
  on public.contract_attachment_state
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists contract_notification_events_no_browser_access on public.contract_notification_events;
create policy contract_notification_events_no_browser_access
  on public.contract_notification_events
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_call_reports_no_browser_access on public.goto_call_reports;
create policy goto_call_reports_no_browser_access
  on public.goto_call_reports
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_calls_no_browser_access on public.goto_calls;
create policy goto_calls_no_browser_access
  on public.goto_calls
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_lines_no_browser_access on public.goto_lines;
create policy goto_lines_no_browser_access
  on public.goto_lines
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_operator_mappings_no_browser_access on public.goto_operator_mappings;
create policy goto_operator_mappings_no_browser_access
  on public.goto_operator_mappings
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_phone_numbers_no_browser_access on public.goto_phone_numbers;
create policy goto_phone_numbers_no_browser_access
  on public.goto_phone_numbers
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_sync_runs_no_browser_access on public.goto_sync_runs;
create policy goto_sync_runs_no_browser_access
  on public.goto_sync_runs
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists goto_users_no_browser_access on public.goto_users;
create policy goto_users_no_browser_access
  on public.goto_users
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists tv_dashboard_settings_no_browser_access on public.tv_dashboard_settings;
create policy tv_dashboard_settings_no_browser_access
  on public.tv_dashboard_settings
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists tv_marketing_projects_no_browser_access on public.tv_marketing_projects;
create policy tv_marketing_projects_no_browser_access
  on public.tv_marketing_projects
  for all
  to anon, authenticated
  using (false)
  with check (false);

drop policy if exists web_push_subscriptions_no_browser_access on public.web_push_subscriptions;
create policy web_push_subscriptions_no_browser_access
  on public.web_push_subscriptions
  for all
  to anon, authenticated
  using (false)
  with check (false);

revoke execute on function public.broadcast_bi_site_dashboard_refresh() from public;
revoke execute on function public.broadcast_bi_site_dashboard_refresh() from anon;
revoke execute on function public.broadcast_bi_site_dashboard_refresh() from authenticated;
