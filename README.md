# WILO — Personal Finance Web App

WILO v1.0 is a Next.js + Supabase starter for a multi-user personal finance app.

## Included in this starter
- Email/password sign-up and login via Supabase Auth
- Per-user data isolation with PostgreSQL Row Level Security (RLS)
- User profile and starter categories generated on signup
- Accounts, transactions, savings goals data model
- Dashboard summary, expense category overview, recent transactions
- Add/delete transaction flow
- Responsive monochrome UI and WILO mascot artwork

## Setup

### 1. Create a Supabase project
Create a project at https://supabase.com and copy:
- Project URL
- Publishable key (or legacy anon key)

### 2. Create database tables and security policies
In Supabase Dashboard → SQL Editor, run `supabase/schema.sql`.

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
