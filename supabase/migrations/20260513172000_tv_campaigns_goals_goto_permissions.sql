alter table public.tv_dashboard_settings
  add column if not exists active_campaign_keys text[] not null default '{}',
  add column if not exists vestibular_goal_total integer not null default 0 check (vestibular_goal_total >= 0),
  add column if not exists vestibular_front_goals jsonb not null default '{}'::jsonb;

create or replace function public.default_dashboard_permissions(function_key_value text)
returns text[]
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case public.resolve_function_key(function_key_value)
    when 'admin' then array[
      'minhas-informacoes',
      'consolidado',
      'automacoes',
      'goto-geral',
      'goto-extensao',
      'goto-vestibular',
      'extensao',
      'vestibular',
      'marketing',
      'contratos',
      'config',
      'tv-marketing',
      'tv-vestibular',
      'tv-extensao',
      'comercial'
    ]::text[]
    when 'gestor' then array[
      'minhas-informacoes',
      'consolidado',
      'goto-geral',
      'goto-extensao',
      'goto-vestibular',
      'extensao',
      'vestibular',
      'marketing',
      'config',
      'comercial'
    ]::text[]
    else array['minhas-informacoes', 'config']::text[]
  end;
$function$;

create or replace function public.normalize_dashboard_permissions(raw_permissions text[], function_key_value text)
returns text[]
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  with expanded as (
    select expanded_key as raw_key
    from unnest(coalesce(raw_permissions, array[]::text[])) as p(raw_key)
    cross join lateral unnest(
      case lower(trim(p.raw_key))
        when 'goto' then array['goto-geral','goto-extensao','goto-vestibular']::text[]
        else array[lower(trim(p.raw_key))]::text[]
      end
    ) as e(expanded_key)
  ),
  allowed as (
    select *
    from unnest(array[
      'minhas-informacoes',
      'consolidado',
      'automacoes',
      'goto-geral',
      'goto-extensao',
      'goto-vestibular',
      'extensao',
      'vestibular',
      'marketing',
      'contratos',
      'config',
      'tv-marketing',
      'tv-vestibular',
      'tv-extensao',
      'comercial'
    ]::text[]) with ordinality as a(key, ord)
  ),
  cleaned as (
    select distinct a.key, a.ord
    from expanded p
    join allowed a on a.key = p.raw_key
  ),
  normalized as (
    select array(select key from cleaned order by ord) as dashboards
  )
  select case
    when coalesce(array_length((select dashboards from normalized), 1), 0) > 0
      then (select dashboards from normalized)
    else public.default_dashboard_permissions(function_key_value)
  end;
$function$;

create or replace function public.is_valid_dashboard_permissions(raw_permissions text[])
returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  with expanded as (
    select expanded_key as key
    from unnest(coalesce(raw_permissions, array[]::text[])) as p(raw_key)
    cross join lateral unnest(
      case lower(trim(p.raw_key))
        when 'goto' then array['goto-geral','goto-extensao','goto-vestibular']::text[]
        else array[lower(trim(p.raw_key))]::text[]
      end
    ) as e(expanded_key)
  ),
  invalid as (
    select 1
    from expanded
    where key not in (
      'minhas-informacoes',
      'consolidado',
      'automacoes',
      'goto-geral',
      'goto-extensao',
      'goto-vestibular',
      'extensao',
      'vestibular',
      'marketing',
      'contratos',
      'config',
      'tv-marketing',
      'tv-vestibular',
      'tv-extensao',
      'comercial'
    )
    limit 1
  )
  select
    raw_permissions is not null
    and coalesce(array_length(raw_permissions, 1), 0) > 0
    and not exists (select 1 from invalid);
$function$;
