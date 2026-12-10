create table if not exists public.malak_theme_backgrounds (
  asset_key text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  tab text not null check (tab in ('portfolio', 'cronometro', 'categorias')),
  jpeg_base64 text not null check (length(jpeg_base64) between 1 and 480000),
  unique (user_id, tab)
);

alter table public.malak_theme_backgrounds enable row level security;
revoke all on public.malak_theme_backgrounds from public, anon, authenticated;
grant select on public.malak_theme_backgrounds to authenticated;

drop policy if exists malak_read_own_theme_background on public.malak_theme_backgrounds;
create policy malak_read_own_theme_background on public.malak_theme_backgrounds
  for select to authenticated using ((select auth.uid()) = user_id);
