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

-- 6. AI haircut previews cost real money per image, so the server decides who gets one.
--    Only paid or code-unlocked accounts, at most 5 a day and 40 a month each.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;   -- no policies: not readable or writable from the website

create or replace function public.use_ai_preview() returns json
language plpgsql security definer set search_path = public as $$
declare a json; today_n int; month_n int;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'Sign in first.'); end if;
  a := public.my_access();
  if a is null or coalesce(a->>'plan', 'free') = 'free' then return json_build_object('ok', false, 'error', 'AI previews are part of Plus.'); end if;
  select coalesce(sum(count) filter (where day = current_date), 0), coalesce(sum(count), 0)
    into today_n, month_n from public.ai_usage
    where user_id = auth.uid() and day >= date_trunc('month', current_date)::date;
  if today_n >= 5 then return json_build_object('ok', false, 'error', 'That''s 5 previews today. More tomorrow.'); end if;
  if month_n >= 40 then return json_build_object('ok', false, 'error', 'You''ve used this month''s previews.'); end if;
  insert into public.ai_usage (user_id, day, count) values (auth.uid(), current_date, 1)
    on conflict (user_id, day) do update set count = public.ai_usage.count + 1;
  return json_build_object('ok', true, 'left_today', 4 - today_n);
end $$;
revoke all on function public.use_ai_preview() from anon, public;
grant execute on function public.use_ai_preview() to authenticated;

-- Functions are callable by everyone (PUBLIC) unless revoked, not just by anon. Close that gap.
revoke all on function public.redeem_code(text) from public;
revoke all on function public.my_access() from public;
revoke all on function public.handle_new_user() from anon, authenticated, public;

-- Handy commands (run in the SQL Editor when you need them):
--   Turn the trial off for everyone:  update public.coupons set active = false where code = 'TRIAL2027';
--   Turn it back on:                  update public.coupons set active = true  where code = 'TRIAL2027';
--   AI preview use this month:      select p.email, sum(u.count) from public.ai_usage u join public.profiles p on p.id = u.user_id where u.day >= date_trunc('month', current_date) group by 1 order by 2 desc;
--   See who signed up / redeemed:     select email, plan, coupon, plan_since, created_at from public.profiles order by created_at desc;
