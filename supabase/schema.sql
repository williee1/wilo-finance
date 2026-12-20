-- WILO v1.0 — Supabase schema
-- Run in Supabase SQL Editor. All personal data is protected by RLS.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  currency text not null default 'IDR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  account_type text not null default 'cash' check (account_type in ('cash','bank','e_wallet','credit_card','other')),
  opening_balance numeric(18,2) not null default 0 check (opening_balance >= 0),
  currency text not null default 'IDR',
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income','expense')),
  icon text not null default 'circle',
  created_at timestamptz not null default now(),
  unique(user_id, name, kind)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  category_id uuid not null references public.categories(id) on delete restrict,
  title text not null,
  amount numeric(18,2) not null check (amount > 0),
  kind text not null check (kind in ('income','expense')),
  occurred_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  amount_limit numeric(18,2) not null check (amount_limit > 0),
  period_month date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(18,2) not null check (target_amount > 0),
  current_amount numeric(18,2) not null default 0 check (current_amount >= 0),
  target_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount numeric(18,2) not null check (amount >= 0),
  due_date date not null,
  is_paid boolean not null default false,
  recurrence text not null default 'none' check (recurrence in ('none','weekly','monthly','yearly')),
  created_at timestamptz not null default now()
);

create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  title text not null,
  amount numeric(18,2) not null check (amount > 0),
  kind text not null check (kind in ('income','expense')),
  cadence text not null check (cadence in ('weekly','monthly','yearly')),
  next_run date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Auto-create a profile and starter categories for each new account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  insert into public.categories(user_id, name, kind, icon) values
    (new.id,'Gaji','income','wallet'),
    (new.id,'Bonus','income','gift'),
    (new.id,'Freelance','income','laptop'),
    (new.id,'Makanan & Minuman','expense','utensils'),
    (new.id,'Transportasi','expense','car'),
    (new.id,'Tempat Tinggal','expense','house'),
    (new.id,'Belanja','expense','shopping-bag'),
    (new.id,'Kesehatan','expense','heart'),
    (new.id,'Hiburan','expense','clapperboard'),
    (new.id,'Tagihan','expense','receipt'),
    (new.id,'Lainnya','expense','circle')
  on conflict (user_id, name, kind) do nothing;

  insert into public.accounts(user_id, name, account_type, opening_balance)
  values (new.id, 'Cash', 'cash', 0);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_wilo on auth.users;
create trigger on_auth_user_created_wilo
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Enable RLS and isolate each user's rows.
-- profiles uses id as its user key (not user_id).
alter table public.profiles enable row level security;
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (auth.uid() = id);
create policy profiles_insert_own on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy profiles_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy profiles_delete_own on public.profiles for delete to authenticated using (auth.uid() = id);

-- All other personal tables use user_id.
do $$
declare tbl text;
begin
  foreach tbl in array array['accounts','categories','transactions','budgets','savings_goals','bills','recurring_transactions','notifications']
  loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_select_own', tbl);
    execute format('create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)', tbl || '_select_own', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_insert_own', tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)', tbl || '_insert_own', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_update_own', tbl);
    execute format('create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', tbl || '_update_own', tbl);
    execute format('drop policy if exists %I on public.%I', tbl || '_delete_own', tbl);
    execute format('create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)', tbl || '_delete_own', tbl);
  end loop;
end $$;

create index if not exists transactions_user_date_idx on public.transactions(user_id, occurred_at desc);
create index if not exists transactions_account_idx on public.transactions(account_id);
create index if not exists transactions_category_idx on public.transactions(category_id);
create index if not exists budgets_user_month_idx on public.budgets(user_id, period_month);
create index if not exists goals_user_idx on public.savings_goals(user_id);

-- ============ WILO v2 additions ============
-- Transfers between a user's own accounts (e.g. BCA -> GoPay)
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  from_account_id uuid not null references public.accounts(id) on delete cascade,
  to_account_id uuid not null references public.accounts(id) on delete cascade,
  amount numeric(18,2) not null check (amount > 0),
  occurred_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  check (from_account_id <> to_account_id)
);
alter table public.transfers enable row level security;
drop policy if exists transfers_select_own on public.transfers;
drop policy if exists transfers_insert_own on public.transfers;
drop policy if exists transfers_update_own on public.transfers;
drop policy if exists transfers_delete_own on public.transfers;
create policy transfers_select_own on public.transfers for select to authenticated using (auth.uid() = user_id);
create policy transfers_insert_own on public.transfers for insert to authenticated with check (auth.uid() = user_id);
create policy transfers_update_own on public.transfers for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy transfers_delete_own on public.transfers for delete to authenticated using (auth.uid() = user_id);
create index if not exists transfers_user_date_idx on public.transfers(user_id, occurred_at desc);
create index if not exists transfers_from_idx on public.transfers(from_account_id);
create index if not exists transfers_to_idx on public.transfers(to_account_id);

-- Remember each user's language
alter table public.profiles add column if not exists language text not null default 'id' check (language in ('id','en'));

create index if not exists bills_user_idx on public.bills(user_id, due_date);
create index if not exists recurring_user_idx on public.recurring_transactions(user_id, next_run);

-- The signup trigger function should not be callable through the API
revoke execute on function public.handle_new_user() from anon, authenticated, public;
-- ============ WILO Premium (subscriptions via Midtrans) ============
-- Premium status lives on the profile. Users can read it but never change it themselves.
alter table public.profiles add column if not exists premium_until timestamptz;

-- Users may only update their own name, currency and language (not premium_until or created_at).
revoke update on public.profiles from authenticated, anon;
grant update (display_name, currency, language, updated_at) on public.profiles to authenticated;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  order_id text not null unique,
  amount numeric(18,2) not null check (amount > 0),
  months int not null default 1 check (months between 1 and 12),
  status text not null default 'pending' check (status in ('pending','paid','failed','expired')),
  provider text not null default 'midtrans',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table public.payments enable row level security;
drop policy if exists payments_select_own on public.payments;
drop policy if exists payments_insert_own on public.payments;
create policy payments_select_own on public.payments for select to authenticated using (auth.uid() = user_id);
create policy payments_insert_own on public.payments for insert to authenticated with check (auth.uid() = user_id and status = 'pending' and paid_at is null);
create index if not exists payments_user_idx on public.payments(user_id, created_at desc);

-- Private settings table: no API role can read it.
create table if not exists public.app_secrets (name text primary key, value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated, public;

-- Called only by WILO's server after Midtrans confirms a payment (checked by signature + status API).
create or replace function public.confirm_payment(p_order_id text, p_secret text, p_status text, p_amount numeric)
returns text language plpgsql security definer set search_path = public as $$
declare pay public.payments; prof public.profiles; base timestamptz;
begin
  if p_secret is null or p_secret <> (select value from public.app_secrets where name = 'webhook_secret') then
    raise exception 'forbidden';
  end if;
  select * into pay from public.payments where order_id = p_order_id for update;
  if not found then return 'unknown_order'; end if;
  if pay.status = 'paid' then return 'already_paid'; end if;
  if p_status = 'paid' then
    if p_amount < pay.amount then return 'amount_mismatch'; end if;
    select * into prof from public.profiles where id = pay.user_id for update;
    base := greatest(now(), coalesce(prof.premium_until, now()), prof.created_at + interval '14 days');
    update public.profiles set premium_until = base + make_interval(days => 30 * pay.months), updated_at = now() where id = pay.user_id;
    update public.payments set status = 'paid', paid_at = now() where id = pay.id;
    return 'activated';
  elsif p_status in ('failed','expired') then
    update public.payments set status = p_status where id = pay.id;
    return p_status;
  end if;
  return 'pending';
end; $$;
revoke execute on function public.confirm_payment(text, text, text, numeric) from public, authenticated;
grant execute on function public.confirm_payment(text, text, text, numeric) to anon;

-- Then, once, with your own random secret (same value as WILO_WEBHOOK_SECRET on Vercel):
-- insert into public.app_secrets(name, value) values ('webhook_secret', '<random secret>') on conflict (name) do update set value = excluded.value;
-- ============ WILO admin + manual payments ============
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated, public;

create table if not exists public.app_settings (key text primary key, value text not null default '', updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated, public;

alter table public.payments add column if not exists note text;
alter table public.payments add column if not exists reviewed_at timestamptz;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.admins where user_id = auth.uid());
$$;

-- Manual payment instructions (bank / e-wallet / QRIS text) shown to users. Empty = manual payments off.
create or replace function public.get_payment_info() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.app_settings where key = 'manual_payment_info'), '');
$$;

create or replace function public.admin_set_payment_info(p_text text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.app_settings(key, value, updated_at) values ('manual_payment_info', left(coalesce(p_text, ''), 2000), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end; $$;

-- A user says "I've paid": records a pending manual payment for the admin to check.
create or replace function public.request_manual_payment(p_months int, p_note text) returns text language plpgsql security definer set search_path = public as $$
declare oid text;
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if p_months not in (1, 3, 12) then raise exception 'bad_months'; end if;
  if (select count(*) from public.payments where user_id = auth.uid() and provider = 'manual' and status = 'pending') >= 3 then return 'too_many_pending'; end if;
  oid := 'MAN-' || upper(to_hex((extract(epoch from now()) * 1000)::bigint)) || '-' || upper(left(auth.uid()::text, 6));
  insert into public.payments(user_id, order_id, amount, months, status, provider, note)
  values (auth.uid(), oid, 5000 * p_months, p_months, 'pending', 'manual', left(coalesce(p_note, ''), 200));
  return oid;
end; $$;

-- Admin: list payments with the payer's email
create or replace function public.admin_list_payments(p_status text default 'pending')
returns table(id uuid, order_id text, email text, amount numeric, months int, status text, provider text, note text, created_at timestamptz, premium_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
    select p.id, p.order_id, u.email::text, p.amount, p.months, p.status, p.provider, p.note, p.created_at, pr.premium_until
    from public.payments p join auth.users u on u.id = p.user_id left join public.profiles pr on pr.id = p.user_id
    where p_status = 'all' or p.status = p_status
    order by p.created_at desc limit 200;
end; $$;

create or replace function public.extend_premium(p_user uuid, p_months int) returns timestamptz language plpgsql security definer set search_path = public as $$
declare prof public.profiles; base timestamptz; newu timestamptz;
begin
  select * into prof from public.profiles where id = p_user for update;
  if not found then raise exception 'no_profile'; end if;
  base := greatest(now(), coalesce(prof.premium_until, now()), prof.created_at + interval '14 days');
  newu := base + make_interval(days => 30 * p_months);
  update public.profiles set premium_until = newu, updated_at = now() where id = p_user;
  return newu;
end; $$;
revoke execute on function public.extend_premium(uuid, int) from public, anon, authenticated;

-- Admin: approve or reject a manual payment
create or replace function public.admin_review_payment(p_id uuid, p_approve boolean) returns text language plpgsql security definer set search_path = public as $$
declare pay public.payments;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into pay from public.payments where id = p_id for update;
  if not found then return 'unknown'; end if;
  if pay.status <> 'pending' then return 'already_' || pay.status; end if;
  if p_approve then
    perform public.extend_premium(pay.user_id, pay.months);
    update public.payments set status = 'paid', paid_at = now(), reviewed_at = now() where id = p_id;
    return 'activated';
  end if;
  update public.payments set status = 'failed', reviewed_at = now() where id = p_id;
  return 'rejected';
end; $$;

-- Admin: give Premium directly by email (e.g. paid via chat)
create or replace function public.admin_grant_premium(p_email text, p_months int) returns timestamptz language plpgsql security definer set search_path = public as $$
declare uid uuid; newu timestamptz;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_months not in (1, 3, 12) then raise exception 'bad_months'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'no_user'; end if;
  newu := public.extend_premium(uid, p_months);
  insert into public.payments(user_id, order_id, amount, months, status, provider, note, paid_at, reviewed_at)
  values (uid, 'ADM-' || upper(to_hex((extract(epoch from now()) * 1000)::bigint)), 5000 * p_months, p_months, 'paid', 'manual', 'Diaktifkan admin', now(), now());
  return newu;
end; $$;

-- confirm_payment (Midtrans) now shares extend_premium
create or replace function public.confirm_payment(p_order_id text, p_secret text, p_status text, p_amount numeric)
returns text language plpgsql security definer set search_path = public as $$
declare pay public.payments;
begin
  if p_secret is null or p_secret <> (select value from public.app_secrets where name = 'webhook_secret') then raise exception 'forbidden'; end if;
  select * into pay from public.payments where order_id = p_order_id for update;
  if not found then return 'unknown_order'; end if;
  if pay.status = 'paid' then return 'already_paid'; end if;
  if p_status = 'paid' then
    if p_amount < pay.amount then return 'amount_mismatch'; end if;
    perform public.extend_premium(pay.user_id, pay.months);
    update public.payments set status = 'paid', paid_at = now() where id = pay.id;
    return 'activated';
  elsif p_status in ('failed','expired') then
    update public.payments set status = p_status where id = pay.id;
    return p_status;
  end if;
  return 'pending';
end; $$;

revoke execute on function public.is_admin(), public.get_payment_info(), public.admin_set_payment_info(text), public.request_manual_payment(int, text),
  public.admin_list_payments(text), public.admin_review_payment(uuid, boolean), public.admin_grant_premium(text, int) from public, anon;
grant execute on function public.is_admin(), public.admin_set_payment_info(text), public.request_manual_payment(int, text),
  public.admin_list_payments(text), public.admin_review_payment(uuid, boolean), public.admin_grant_premium(text, int) to authenticated;
grant execute on function public.get_payment_info() to anon, authenticated;
revoke execute on function public.confirm_payment(text, text, text, numeric) from public, authenticated;
grant execute on function public.confirm_payment(text, text, text, numeric) to anon;
