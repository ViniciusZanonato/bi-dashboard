do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'password'
  ) then
    update public.profiles
    set password = ''
    where coalesce(password::text, '') <> ''
      and coalesce(password_hash::text, '') <> '';
  end if;
end $$;

revoke all privileges on table public.profiles_access_matrix from anon;
revoke all privileges on table public.profiles_access_matrix from authenticated;
