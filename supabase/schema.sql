-- Afterglow: cloud diary. Run once in Supabase → SQL Editor → New query → Run.
-- Every row and file belongs to its owner; nobody else can read or change it (Row Level Security).

-- 1. Days (text, analysis, tokens…) — photos, voice and cover live in Storage
create table if not exists public.days (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  date       date        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.days enable row level security;

drop policy if exists "days: owner reads"   on public.days;
drop policy if exists "days: owner inserts" on public.days;
drop policy if exists "days: owner updates" on public.days;
drop policy if exists "days: owner deletes" on public.days;

create policy "days: owner reads"   on public.days for select using (auth.uid() = user_id);
create policy "days: owner inserts" on public.days for insert with check (auth.uid() = user_id);
create policy "days: owner updates" on public.days for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "days: owner deletes" on public.days for delete using (auth.uid() = user_id);

-- 2. Private bucket for photos / voice / cover: <user id>/<day id>/<file>
insert into storage.buckets (id, name, public, file_size_limit)
values ('day-files', 'day-files', false, 10485760) -- 10 MB per file
on conflict (id) do nothing;

drop policy if exists "day-files: owner reads"   on storage.objects;
drop policy if exists "day-files: owner writes"  on storage.objects;
drop policy if exists "day-files: owner updates" on storage.objects;
drop policy if exists "day-files: owner deletes" on storage.objects;

create policy "day-files: owner reads" on storage.objects for select
  using (bucket_id = 'day-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "day-files: owner writes" on storage.objects for insert
  with check (bucket_id = 'day-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "day-files: owner updates" on storage.objects for update
  using (bucket_id = 'day-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "day-files: owner deletes" on storage.objects for delete
  using (bucket_id = 'day-files' and (storage.foldername(name))[1] = auth.uid()::text);
