export type Lang = "id" | "en";
export type Kind = "income" | "expense";
export type AccountType = "cash" | "bank" | "e_wallet" | "credit_card" | "other";
export type Cadence = "weekly" | "monthly" | "yearly";
export type Recurrence = "none" | Cadence;

export type Profile = { id: string; display_name: string | null; currency: string; language?: Lang; created_at?: string; premium_until?: string | null };
export type Account = { id: string; name: string; account_type: AccountType; opening_balance: number; currency: string; created_at?: string };
export type Category = { id: string; name: string; kind: Kind; icon: string; created_at?: string };
export type Tx = { id: string; title: string; amount: number; kind: Kind; occurred_at: string; note: string | null; account_id: string; category_id: string; created_at?: string };
export type Transfer = { id: string; from_account_id: string; to_account_id: string; amount: number; occurred_at: string; note: string | null; created_at?: string };
export type Goal = { id: string; name: string; target_amount: number; current_amount: number; target_date: string | null; created_at?: string };
export type Budget = { id: string; category_id: string | null; name: string; amount_limit: number; period_month: string; created_at?: string };
export type Bill = { id: string; name: string; amount: number; due_date: string; is_paid: boolean; recurrence: Recurrence; created_at?: string };
export type Recurring = { id: string; account_id: string | null; category_id: string | null; title: string; amount: number; kind: Kind; cadence: Cadence; next_run: string; is_active: boolean; created_at?: string };

export type Tables = {
  accounts: Account;
  categories: Category;
  transactions: Tx;
  transfers: Transfer;
  savings_goals: Goal;
  budgets: Budget;
  bills: Bill;
  recurring_transactions: Recurring;
};
export type TableName = keyof Tables;

export type DataState = { [K in TableName]: Tables[K][] };

export type Page = "dashboard" | "transactions" | "budgets" | "savings" | "bills" | "reports" | "categories" | "accounts" | "settings" | "admin";
