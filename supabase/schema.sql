begin;

create table if not exists public.malak_portfolios (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

alter table public.malak_portfolios enable row level security;
revoke all on public.malak_portfolios from anon;
grant select, insert, update on public.malak_portfolios to authenticated;

drop policy if exists malak_read_own on public.malak_portfolios;
create policy malak_read_own on public.malak_portfolios
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists malak_insert_own on public.malak_portfolios;
create policy malak_insert_own on public.malak_portfolios
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists malak_update_own on public.malak_portfolios;
create policy malak_update_own on public.malak_portfolios
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('malak-photos', 'malak-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg'];

drop policy if exists malak_read_own_photo on storage.objects;
create policy malak_read_own_photo on storage.objects
  for select to authenticated using (
    bucket_id = 'malak-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists malak_insert_own_photo on storage.objects;
create policy malak_insert_own_photo on storage.objects
  for insert to authenticated with check (
    bucket_id = 'malak-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists malak_delete_own_photo on storage.objects;
create policy malak_delete_own_photo on storage.objects
  for delete to authenticated using (
    bucket_id = 'malak-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

commit;
