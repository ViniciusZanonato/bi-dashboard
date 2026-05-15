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
      'goto',
      'extensao',
      'vestibular',
      'marketing',
      'contratos',
      'config',
      'comercial'
    ]::text[]
    when 'gestor' then array[
      'minhas-informacoes',
      'consolidado',
      'goto',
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
  with allowed as (
    select *
    from unnest(array[
      'minhas-informacoes',
      'consolidado',
      'automacoes',
      'goto',
      'extensao',
      'vestibular',
      'marketing',
      'contratos',
      'config',
      'comercial'
    ]::text[]) with ordinality as a(key, ord)
  ),
  cleaned as (
    select distinct a.key, a.ord
    from unnest(coalesce(raw_permissions, array[]::text[])) as p(raw_key)
    join allowed a
      on a.key = lower(trim(p.raw_key))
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
  with invalid as (
    select 1
    from unnest(coalesce(raw_permissions, array[]::text[])) as p(key)
    where lower(trim(p.key)) not in (
      'minhas-informacoes',
      'consolidado',
      'automacoes',
      'goto',
      'extensao',
      'vestibular',
      'marketing',
      'contratos',
      'config',
      'comercial'
    )
    limit 1
  )
  select
    raw_permissions is not null
    and coalesce(array_length(raw_permissions, 1), 0) > 0
    and not exists (select 1 from invalid);
$function$;
