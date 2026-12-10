create schema if not exists malak_private;
revoke all on schema malak_private from public;
grant usage on schema malak_private to anon, authenticated;

create or replace function malak_private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and lower(u.email) = 'malakducorte@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;

create or replace function malak_private.account_directory()
returns table (email text, created_at timestamptz, confirmed boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not malak_private.is_admin() then
    raise exception 'Access restricted to the Malak Du Corte administrator' using errcode = '42501';
  end if;
  return query select u.email::text, u.created_at, u.email_confirmed_at is not null
    from auth.users u order by u.created_at desc, u.id;
end;
$$;

create or replace function malak_private.public_cuts()
returns table (name text, category text, photo text)
language sql stable security definer set search_path = ''
as $$
  select left(cut.value->>'name', 80),
    coalesce(left(cat.value->>'name', 40), 'Sem categoria'),
    case when split_part(cut.value->>'photo', '/', 1) = u.id::text
      and split_part(cut.value->>'photo', '/', 2) ~* '^[0-9a-f-]{36}\.jpg$'
      and split_part(cut.value->>'photo', '/', 3) = ''
      and cut.value->>'photo' = u.id::text || '/' || split_part(cut.value->>'photo', '/', 2)
      then cut.value->>'photo' end
  from auth.users u
  join public.malak_portfolios p on p.user_id = u.id
  cross join lateral jsonb_array_elements(
    case jsonb_typeof(p.payload->'cuts') when 'array' then p.payload->'cuts' else '[]'::jsonb end
  ) with ordinality cut(value, position)
  left join lateral (
    select c.value from jsonb_array_elements(
      case jsonb_typeof(p.payload->'categories') when 'array' then p.payload->'categories' else '[]'::jsonb end
    ) c(value) where c.value->>'id' = cut.value->>'category' limit 1
  ) cat on true
  where lower(u.email) = 'malakducorte@gmail.com' and u.email_confirmed_at is not null
    and nullif(btrim(cut.value->>'name'), '') is not null
  order by cut.position;
$$;

revoke all on function malak_private.is_admin(), malak_private.account_directory(), malak_private.public_cuts()
  from public, anon, authenticated;
grant execute on function malak_private.is_admin(), malak_private.account_directory() to authenticated;
grant execute on function malak_private.public_cuts() to anon, authenticated;

create or replace function public.malak_is_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select malak_private.is_admin(); $$;

create or replace function public.malak_admin_accounts()
returns table (email text, created_at timestamptz, confirmed boolean)
language sql stable security invoker set search_path = ''
as $$ select * from malak_private.account_directory(); $$;

create or replace function public.malak_public_cuts()
returns table (name text, category text, photo text)
language sql stable security invoker set search_path = ''
as $$ select * from malak_private.public_cuts(); $$;

revoke all on function public.malak_is_admin(), public.malak_admin_accounts(), public.malak_public_cuts()
  from public, anon, authenticated;
grant execute on function public.malak_is_admin(), public.malak_admin_accounts() to authenticated;
grant execute on function public.malak_public_cuts() to anon, authenticated;

drop policy if exists malak_read_public_cut_photo on storage.objects;
create policy malak_read_public_cut_photo on storage.objects
  for select to anon, authenticated using (
    bucket_id = 'malak-photos' and name in (select p.photo from malak_private.public_cuts() p where p.photo is not null)
  );
