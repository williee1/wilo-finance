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
