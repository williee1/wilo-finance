# WILO — Personal Finance Web App

WILO v1.0 is a Next.js + Supabase starter for a multi-user personal finance app.

## Features (v2)
- Email/password sign-up, sign-in and password reset (Supabase Auth)
- Demo mode without an account — data is kept in the browser (localStorage)
- Dashboard per month: total balance, income, expenses, net, spending by category, budgets, upcoming bills, goals
- Transactions: add / edit / delete, search, filters, grouped by day, quick amounts
- Transfers between accounts; each account shows its real current balance
- Budgets per category per month (with "copy from last month")
- Savings goals with "save X per month" hint, add / withdraw savings
- Bills (mark as paid, optional expense record, repeating due dates) and recurring transactions (auto-recorded when due)
- Reports: 6-month trend chart, category breakdown, biggest expenses, CSV export
- Categories with icons, accounts, settings (name, language, password)
- Full Indonesian / English UI (language is remembered per browser and per account)
- Mobile-first: bottom navigation, quick-add button, bottom sheets

## Setup

### 1. Create a Supabase project
Create a project at https://supabase.com and copy:
- Project URL
- Publishable key (or legacy anon key)

### 2. Create database tables and security policies
In Supabase Dashboard → SQL Editor, run `supabase/schema.sql` (safe to re-run; it includes the v2 additions).

This creates tables and RLS policies. The trigger creates a profile, default categories, and a Cash account for each new auth user.

### 3. Configure environment variables
Copy `.env.example` to `.env.local`, then fill in your Supabase project URL and publishable/anon key.

```bash
cp .env.example .env.local
```

### 4. Install and run
Requires Node.js 20.9+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### 5. Email confirmation
For production, configure the Supabase Auth email templates and site URL. If email confirmation is enabled, a new user must confirm their email before signing in.

## Important security notes
- Never put a Supabase service-role key in browser code or `NEXT_PUBLIC_*` variables.
- The app uses the anon/publishable key and relies on RLS.
- Before public launch, add automated tests for cross-user access, validate all inputs server-side, add rate limits and backup/restore procedures, and review auth redirect URLs.
- The current starter UI displays current-month transactions and has initial implementations for Dashboard, Transactions, Accounts, and Savings Goals. Budgets, Reports, Bills & Recurring, Categories management, and Settings are scaffolded navigation items for the next iteration.
- Current dashboard balance is a simple estimate: sum of account opening balances plus income minus expense for the transactions loaded for the current month. For production, use a complete ledger/balance calculation including prior periods and transfers.

## Database overview
- `profiles`
- `accounts`
- `categories`
- `transactions`
- `budgets`
- `savings_goals`
- `bills`
- `recurring_transactions`
- `notifications`

All personal tables have a `user_id` and RLS policies bound to `auth.uid()`.

## WILO Premium (Midtrans)
Premium (Rp 5.000/month, 14-day free trial for new accounts) unlocks: smart "type or talk" input, auto categories,
reports & CSV export. Budgets, bills and recurring transactions stay free. Users can upgrade anytime, even during the trial.

Vercel environment variables:
- `MIDTRANS_SERVER_KEY` (sensitive) and `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` — from Midtrans Dashboard → Settings → Access Keys
- `MIDTRANS_IS_PRODUCTION` — `false` for Sandbox, `true` for real payments
- `WILO_WEBHOOK_SECRET` — same value as the `webhook_secret` row in `public.app_secrets`

Midtrans Dashboard → Settings → Payment → Notification URL: `https://<your-domain>/api/midtrans/notify`

### Manual payments & admin
Until Midtrans keys are set, WILO can take manual payments: an admin writes the bank/e-wallet details on the
Admin page, users tap "I've paid", and the admin approves them (or activates Premium by email).
The Upgrade button stays hidden until either manual payment details or Midtrans keys are set.
Make someone an admin in the Supabase SQL editor:
`insert into public.admins(user_id) select id from auth.users where email = 'you@example.com';`
