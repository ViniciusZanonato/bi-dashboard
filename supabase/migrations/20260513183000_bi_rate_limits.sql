create table if not exists public.bi_rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.bi_rate_limits enable row level security;

revoke all on table public.bi_rate_limits from anon, authenticated;
grant select, insert, update, delete on table public.bi_rate_limits to service_role;

create or replace function public.increment_rate_limit(
  p_key text,
  p_window_seconds integer
)
returns table(attempt_count integer, reset_at timestamptz)
language plpgsql
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_reset_at timestamptz := v_now + make_interval(secs => greatest(p_window_seconds, 1));
begin
  insert into public.bi_rate_limits as rl (key, count, reset_at, updated_at)
  values (p_key, 1, v_reset_at, v_now)
  on conflict (key) do update
    set count = case
          when rl.reset_at <= v_now then 1
          else rl.count + 1
        end,
        reset_at = case
          when rl.reset_at <= v_now then v_reset_at
          else rl.reset_at
        end,
        updated_at = v_now
  returning rl.count, rl.reset_at into attempt_count, reset_at;

  return next;
end;
$$;

revoke all on function public.increment_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.increment_rate_limit(text, integer) to service_role;
