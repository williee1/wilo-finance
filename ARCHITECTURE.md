# WILO v1 architecture

## User journeys
1. Sign up / sign in with email and password.
2. Supabase Auth issues a session.
3. The browser uses the Supabase publishable/anon key.
4. PostgreSQL RLS checks `auth.uid()` for every query.
5. User creates accounts, categories, transactions, goals, budgets, and bills.

## Data ownership
Every personal record contains `user_id uuid references auth.users(id)`.
Policies enforce:
- SELECT: `auth.uid() = user_id`
- INSERT: `auth.uid() = user_id`
- UPDATE: current and new row must belong to `auth.uid()`
- DELETE: `auth.uid() = user_id`

## Next implementation milestones
- Add account create/edit/archive forms and transfers between accounts.
- Add budget CRUD and category spending aggregation by month.
- Add savings goal create/edit and contribution ledger.
- Add bills and recurring transaction scheduler (server-side cron/Edge Function).
- Add CSV export and monthly PDF report.
- Add server-side validation, automated RLS tests, audit log, and backup policy.
