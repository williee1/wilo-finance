import type { Budget, DataState, Tx } from "./types";
import { monthKey } from "./format";

/** Current balance per account: opening + income − expense ± transfers */
export function accountBalances(d: DataState) {
  const map: Record<string, number> = {};
  for (const a of d.accounts) map[a.id] = Number(a.opening_balance) || 0;
  for (const t of d.transactions) if (t.account_id in map) map[t.account_id] += t.kind === "income" ? t.amount : -t.amount;
  for (const x of d.transfers) {
    if (x.from_account_id in map) map[x.from_account_id] -= x.amount;
    if (x.to_account_id in map) map[x.to_account_id] += x.amount;
  }
  return map;
}

export const totalBalance = (d: DataState) => Object.values(accountBalances(d)).reduce((s, v) => s + v, 0);

export const txInMonth = (txs: Tx[], month: string) => txs.filter((t) => monthKey(t.occurred_at) === month);

export function monthTotals(txs: Tx[], month: string) {
  let income = 0, expense = 0;
  for (const t of txInMonth(txs, month)) t.kind === "income" ? (income += t.amount) : (expense += t.amount);
  return { income, expense, net: income - expense };
}

export function spendingByCategory(d: DataState, month: string) {
  const sums: Record<string, number> = {};
  for (const t of txInMonth(d.transactions, month)) if (t.kind === "expense") sums[t.category_id] = (sums[t.category_id] || 0) + t.amount;
  return d.categories
    .filter((c) => c.kind === "expense" && sums[c.id])
    .map((c) => ({ ...c, total: sums[c.id] }))
    .sort((a, b) => b.total - a.total);
}

export function budgetSpent(b: Budget, d: DataState) {
  const month = b.period_month.slice(0, 7);
  return txInMonth(d.transactions, month)
    .filter((t) => t.kind === "expense" && (!b.category_id || t.category_id === b.category_id))
    .reduce((s, t) => s + t.amount, 0);
}

export const budgetsForMonth = (d: DataState, month: string) => d.budgets.filter((b) => b.period_month.slice(0, 7) === month);

export const budgetTone = (spent: number, limit: number): "ok" | "warn" | "danger" =>
  spent > limit ? "danger" : spent >= limit * 0.8 ? "warn" : "ok";

export function toCsv(rows: (string | number)[][]) {
  return rows.map((r) => r.map((c) => {
    const s = String(c ?? "");
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}

export function downloadFile(name: string, content: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF" + content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
