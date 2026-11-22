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

-- 3. Promo codes for Pro (safe to re-run this whole file).
-- Add a code by hand here in the SQL Editor — never put real codes in git:
--   insert into public.promo_codes (code, max_uses, pro_days) values ('YOUR-CODE', 10, 30);
create table if not exists public.promo_codes (
  code       text        primary key,
  max_uses   int         not null default 10,
  pro_days   int         not null default 30,
  active     boolean     not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.promo_redemptions (
  code        text        not null references public.promo_codes (code) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  email       text        not null,
  pro_until   timestamptz not null,
  redeemed_at timestamptz not null default now(),
  primary key (code, user_id)
);

-- codes are readable by nobody; a user sees only their own redemptions
alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
drop policy if exists "promo: owner reads" on public.promo_redemptions;
create policy "promo: owner reads" on public.promo_redemptions for select using (auth.uid() = user_id);

-- One atomic step: the code row is locked, so two people can never take the last use together.
create or replace function public.redeem_promo(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code  public.promo_codes;
  v_uid   uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_used  int;
  v_until timestamptz;
begin
  if v_uid is null or v_email = '' then
    return jsonb_build_object('status', 'signin');
  end if;
  select * into v_code from public.promo_codes
    where upper(code) = upper(trim(p_code)) and active
    for update;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;
  select pro_until into v_until from public.promo_redemptions where code = v_code.code and user_id = v_uid;
  if found then
    return jsonb_build_object('status', 'already', 'pro_until', v_until);
  end if;
  select count(*) into v_used from public.promo_redemptions where code = v_code.code;
  if v_used >= v_code.max_uses then
    return jsonb_build_object('status', 'exhausted');
  end if;
  v_until := now() + make_interval(days => v_code.pro_days);
  insert into public.promo_redemptions (code, user_id, email, pro_until) values (v_code.code, v_uid, v_email, v_until);
  return jsonb_build_object('status', 'ok', 'pro_until', v_until);
end;
$$;

revoke all on function public.redeem_promo(text) from public, anon;
grant execute on function public.redeem_promo(text) to authenticated;
