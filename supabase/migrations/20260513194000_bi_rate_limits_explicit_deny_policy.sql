drop policy if exists bi_rate_limits_no_browser_access on public.bi_rate_limits;

create policy bi_rate_limits_no_browser_access
  on public.bi_rate_limits
  for all
  to anon, authenticated
  using (false)
  with check (false);
