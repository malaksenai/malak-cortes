create table if not exists malak_private.admin_identity (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete restrict
);

revoke all on malak_private.admin_identity from public, anon, authenticated;

insert into malak_private.admin_identity (user_id)
select id from auth.users
where lower(email) = 'malakducorte@gmail.com' and email_confirmed_at is not null
on conflict (singleton) do nothing;

do $$
begin
  if not exists (select 1 from malak_private.admin_identity) then
    raise exception 'The confirmed Malak Du Corte administrator must exist before migration';
  end if;
end;
$$;

create or replace function malak_private.has_live_session()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = case
      when (auth.jwt()->>'session_id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then (auth.jwt()->>'session_id')::uuid end
      and s.user_id = (select auth.uid())
      and (s.not_after is null or s.not_after > now())
      and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;

revoke all on function malak_private.has_live_session() from public, anon, authenticated;
grant execute on function malak_private.has_live_session() to authenticated;

create or replace function malak_private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select malak_private.has_live_session()) and exists (
    select 1 from malak_private.admin_identity a
    join auth.users u on u.id = a.user_id
    where a.user_id = (select auth.uid())
      and lower(u.email) = 'malakducorte@gmail.com'
  );
$$;

drop policy if exists malak_portfolio_live_session on public.malak_portfolios;
create policy malak_portfolio_live_session on public.malak_portfolios
  as restrictive for all to authenticated
  using ((select malak_private.has_live_session()))
  with check ((select malak_private.has_live_session()));

drop policy if exists malak_theme_live_session on public.malak_theme_backgrounds;
create policy malak_theme_live_session on public.malak_theme_backgrounds
  as restrictive for select to authenticated
  using ((select malak_private.has_live_session()));

drop policy if exists malak_storage_live_session on storage.objects;
create policy malak_storage_live_session on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'malak-photos' or (select malak_private.has_live_session()))
  with check (bucket_id <> 'malak-photos' or (select malak_private.has_live_session()));

revoke all on public.malak_portfolios from public, anon, authenticated;
grant select, insert, update on public.malak_portfolios to authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
