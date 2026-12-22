-- Clearsky accounts, profiles and access codes.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run. Safe to run again.

-- 1. Profiles: one per account, created automatically when someone signs in with Google.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  plan text not null default 'free',        -- free | plus | pro | elite
  coupon text,                              -- the code that gave them their plan, if any
  plan_since timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);
-- No insert/update policies: people can't give themselves a plan. Only the functions below can.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Codes. Nobody can read this table from the website; codes are only checked by redeem_code().
create table if not exists public.coupons (
  code text primary key,
  plan text not null default 'elite',
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;

insert into public.coupons (code, plan, active, note)
values ('TRIAL2027', 'elite', true, 'Free access to every feature until switched off')
on conflict (code) do nothing;

-- 3. Redeem a code for the signed-in user.
create or replace function public.redeem_code(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare c public.coupons;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'Sign in first.'); end if;
  select * into c from public.coupons where code = upper(trim(p_code));
  if not found or not c.active then return json_build_object('ok', false, 'error', 'That code isn''t valid.'); end if;
  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;
  update public.profiles set plan = c.plan, coupon = c.code, plan_since = now() where id = auth.uid();
  return json_build_object('ok', true, 'plan', c.plan);
end $$;

-- 4. What the signed-in user can use right now. A plan that came from a code ends
--    the moment that code is switched off.
create or replace function public.my_access() returns json
language sql security definer stable set search_path = public as $$
  select json_build_object(
    'plan', case when p.coupon is not null and not coalesce(c.active, false) then 'free' else p.plan end,
    'coupon', p.coupon)
  from public.profiles p left join public.coupons c on c.code = p.coupon
  where p.id = auth.uid();
$$;

revoke all on function public.redeem_code(text) from anon;
revoke all on function public.my_access() from anon;
grant execute on function public.redeem_code(text) to authenticated;
grant execute on function public.my_access() to authenticated;

-- 5. Account page: read your own profile, rename yourself, delete your own account.
grant select on public.profiles to authenticated;

create or replace function public.update_my_name(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  update public.profiles set full_name = nullif(left(trim(p_name), 80), '') where id = auth.uid();
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  delete from auth.users where id = auth.uid();   -- the profile goes with it (on delete cascade)
end $$;

revoke all on function public.update_my_name(text) from anon, public;
revoke all on function public.delete_my_account() from anon, public;
grant execute on function public.update_my_name(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- Handy commands (run in the SQL Editor when you need them):
--   Turn the trial off for everyone:  update public.coupons set active = false where code = 'TRIAL2027';
--   Turn it back on:                  update public.coupons set active = true  where code = 'TRIAL2027';
--   See who signed up / redeemed:     select email, plan, coupon, plan_since, created_at from public.profiles order by created_at desc;

-- 6. Free trial tied to an account (email required), plus when someone was last active.
alter table public.profiles add column if not exists trial_started_at timestamptz;
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- Starts the 7-day trial the first time a signed-in person opens Today (never restarts it),
-- records that they were active, and returns when their trial began.
create or replace function public.start_trial() returns json
language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  if auth.uid() is null then return json_build_object('ok', false); end if;
  insert into public.profiles (id, email) select id, email from auth.users where id = auth.uid() on conflict (id) do nothing;
  update public.profiles set trial_started_at = coalesce(trial_started_at, now()), last_seen_at = now()
    where id = auth.uid() returning trial_started_at into t;
  return json_build_object('ok', true, 'trial_started_at', t);
end $$;
revoke all on function public.start_trial() from anon, public;
grant execute on function public.start_trial() to authenticated;

-- 7. Owner dashboard (admin.html). Only emails in this table can read it. Nobody can read or
--    change this table from the website; add yourself in the SQL Editor:
--      insert into public.admins (email) values ('you@example.com');
create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.admins a join auth.users u on lower(u.email) = lower(a.email) where u.id = auth.uid());
$$;

-- One row per account, with only what's needed to run the business: email, plan, trial and dates.
-- No names, photos, scan results or progress.
create or replace function public.admin_users() returns table (
  email text, status text, plan text, code text, trial_days_left int,
  signed_up timestamptz, trial_started timestamptz, last_seen timestamptz, confirmed boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query
  select u.email::text,
    case
      when p.plan is not null and p.plan <> 'free' and p.coupon is null then 'paying'
      when p.coupon is not null and coalesce(c.active, false) then 'code'
      when p.trial_started_at is not null and p.trial_started_at > now() - interval '7 days' then 'trial'
      when p.trial_started_at is not null then 'trial ended'
      else 'free' end,
    coalesce(p.plan, 'free'), p.coupon,
    case when p.trial_started_at is null then null
      else greatest(0, 7 - floor(extract(epoch from (now() - p.trial_started_at)) / 86400)::int) end,
    u.created_at, p.trial_started_at, coalesce(p.last_seen_at, u.last_sign_in_at), u.email_confirmed_at is not null
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.coupons c on c.code = p.coupon
  order by u.created_at desc;
end $$;
revoke all on function public.is_admin() from anon, public;
revoke all on function public.admin_users() from anon, public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_users() to authenticated;

-- 8. Weekly check-in reminder email (opt-in) and one-click unsubscribe.
alter table public.profiles add column if not exists remind_checkin boolean not null default false;
alter table public.profiles add column if not exists next_checkin_at timestamptz;
alter table public.profiles add column if not exists last_reminded_at timestamptz;
alter table public.profiles add column if not exists unsub_token uuid not null default gen_random_uuid();

create or replace function public.set_checkin_reminder(enable boolean, next_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.profiles (id, email) select id, email from auth.users where id = auth.uid() on conflict (id) do nothing;
  update public.profiles set remind_checkin = enable, next_checkin_at = coalesce(next_at, next_checkin_at, now() + interval '7 days') where id = auth.uid();
end $$;
revoke all on function public.set_checkin_reminder(boolean, timestamptz) from anon, public;
grant execute on function public.set_checkin_reminder(boolean, timestamptz) to authenticated;

-- Anyone with the link in a reminder email can switch reminders off, no sign-in needed.
create or replace function public.unsubscribe_reminders(token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.profiles set remind_checkin = false where unsub_token = token;
  get diagnostics n = row_count;
  return n > 0;
end $$;
grant execute on function public.unsubscribe_reminders(uuid) to anon, authenticated;

-- Used only by the scheduled sender (service role): who is due, then mark them sent.
create or replace function public.due_reminders() returns table (id uuid, email text, name text, token uuid)
language sql security definer stable set search_path = public as $$
  select p.id, u.email::text, coalesce(p.full_name, split_part(u.email, '@', 1)), p.unsub_token
  from public.profiles p join auth.users u on u.id = p.id
  where p.remind_checkin and u.email_confirmed_at is not null
    and p.next_checkin_at <= now()
    and (p.last_reminded_at is null or p.last_reminded_at < p.next_checkin_at);
$$;
create or replace function public.mark_reminded(ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update public.profiles set last_reminded_at = now() where id = any(ids);
$$;
revoke all on function public.due_reminders() from anon, authenticated, public;
revoke all on function public.mark_reminded(uuid[]) from anon, authenticated, public;

-- 9. Private progress-photo backup (opt-in). Each account can only touch its own folder.
insert into storage.buckets (id, name, public) values ('progress', 'progress', false) on conflict (id) do nothing;
drop policy if exists "progress own read" on storage.objects;
drop policy if exists "progress own write" on storage.objects;
drop policy if exists "progress own update" on storage.objects;
drop policy if exists "progress own delete" on storage.objects;
create policy "progress own read" on storage.objects for select to authenticated using (bucket_id = 'progress' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "progress own write" on storage.objects for insert to authenticated with check (bucket_id = 'progress' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "progress own update" on storage.objects for update to authenticated using (bucket_id = 'progress' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "progress own delete" on storage.objects for delete to authenticated using (bucket_id = 'progress' and (storage.foldername(name))[1] = auth.uid()::text);
