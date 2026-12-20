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
