"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Plus, Pencil, Trash2, Search, Wallet, Landmark, Smartphone, CreditCard, Banknote, CircleDot,
  Copy, Download, Pause, Play, CheckCircle2, Target, Globe, LogOut, KeyRound, RotateCcw, User, Info,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Ctx, TxSheetState } from "./forms";
import { CatIcon, Empty, Field, Progress, useUi } from "./ui";
import { Locked, PlanLine } from "./premium";
import { tr } from "@/lib/i18n";
import type { Account, AccountType, Bill, Budget, Category, Goal, Kind, Page, Recurring, Transfer, Tx } from "@/lib/types";
import { accountBalances, budgetSpent, budgetTone, budgetsForMonth, downloadFile, monthTotals, spendingByCategory, toCsv, totalBalance, txInMonth } from "@/lib/compute";
import { compact, dateKey, daysBetween, fmtDate, fmtMonth, idr, monthKey, monthsBetween, pct, shiftMonth, signedIdr, thisMonth, today } from "@/lib/format";

export type Openers = {
  tx: (s: TxSheetState) => void;
  account: (s: { account?: Account }) => void;
  goal: (s: { goal?: Goal }) => void;
  savings: (g: Goal) => void;
  budget: (s: { budget?: Budget }) => void;
  bill: (s: { bill?: Bill }) => void;
  pay: (b: Bill) => void;
  recurring: (s: { item?: Recurring }) => void;
  category: (s: { category?: Category; kind?: Kind }) => void;
};
type ViewProps = { c: Ctx; month: string; open: Openers; go: (p: Page) => void };

const ACCOUNT_ICONS: Record<AccountType, typeof Wallet> = { cash: Banknote, bank: Landmark, e_wallet: Smartphone, credit_card: CreditCard, other: CircleDot };

/* ---------------- shared row ---------------- */
type Item = { type: "tx"; tx: Tx; at: string } | { type: "transfer"; tr: Transfer; at: string };

function ItemRow({ c, item, onOpen, showDate = true }: { c: Ctx; item: Item; onOpen: () => void; showDate?: boolean }) {
  const { w, t, lang } = c;
  const acc = (id: string) => tr(w.data.accounts.find((a) => a.id === id)?.name, lang) || "—";
  if (item.type === "transfer") {
    const x = item.tr;
    return (
      <button className="transaction" onClick={onOpen}>
        <span className="tx-icon transfer"><ArrowLeftRight size={17} aria-hidden /></span>
        <span className="tx-main"><b>{x.note ? tr(x.note, lang) : t("transfer")}</b><small>{acc(x.from_account_id)} → {acc(x.to_account_id)}{showDate ? " · " + fmtDate(x.occurred_at, lang, { day: "numeric", month: "short" }) : ""}</small></span>
        <strong className="transfer">{idr(x.amount)}</strong>
      </button>
    );
  }
  const x = item.tx;
  const cat = w.data.categories.find((k) => k.id === x.category_id);
  return (
    <button className="transaction" onClick={onOpen}>
      <span className={`tx-icon ${x.kind}`}><CatIcon name={cat?.icon} size={17} /></span>
      <span className="tx-main"><b>{tr(x.title, lang)}</b><small>{cat ? tr(cat.name, lang) : t("uncategorized")} · {acc(x.account_id)}{showDate ? " · " + fmtDate(x.occurred_at, lang, { day: "numeric", month: "short" }) : ""}</small></span>
      <strong className={x.kind}>{x.kind === "income" ? "+" : "−"} {idr(x.amount)}</strong>
    </button>
  );
}

const openItem = (open: Openers, item: Item) => item.type === "tx" ? open.tx({ mode: item.tx.kind, tx: item.tx }) : open.tx({ mode: "transfer", transfer: item.tr });

function useItems(c: Ctx) {
  return useMemo<Item[]>(() => [
    ...c.w.data.transactions.map((tx) => ({ type: "tx" as const, tx, at: tx.occurred_at })),
    ...c.w.data.transfers.map((x) => ({ type: "transfer" as const, tr: x, at: x.occurred_at })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)), [c.w.data.transactions, c.w.data.transfers]);
}

function PanelHead({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return <div className="panel-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{action}</div>;
}

/* ======================= Dashboard ======================= */
export function Dashboard({ c, month, open, go }: ViewProps) {
  const { w, t, lang } = c;
  const d = w.data;
  const totals = monthTotals(d.transactions, month);
  const prev = monthTotals(d.transactions, shiftMonth(month, -1));
  const cats = spendingByCategory(d, month);
  const maxCat = Math.max(1, ...cats.map((x) => x.total));
  const items = useItems(c).filter((i) => monthKey(i.at) === month).slice(0, 6);
  const budgets = budgetsForMonth(d, month);
  const upcoming = d.bills.filter((b) => !b.is_paid && daysBetween(today(), b.due_date) <= 7).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const change = (now: number, before: number) => before > 0 ? Math.round(((now - before) / before) * 100) : null;
  const expChange = change(totals.expense, prev.expense);

  return (
    <>
      <section className="stats">
        <article className="balance-card">
          <div className="stat-head">{t("totalBalance")} <Wallet size={18} aria-hidden /></div>
          <strong>{signedIdr(totalBalance(d))}</strong>
          <small>{t("totalBalanceHint")}</small>
          <button className="balance-link" onClick={() => go("accounts")}>{t("accounts")} →</button>
        </article>
        <article className="stat-card"><div className="stat-head"><ArrowDownLeft size={18} aria-hidden /> {t("incomeLabel")}</div><strong className="income">{idr(totals.income)}</strong><small>{t("incomeHint")}</small></article>
        <article className="stat-card"><div className="stat-head"><ArrowUpRight size={18} aria-hidden /> {t("expenseLabel")}</div><strong>{idr(totals.expense)}</strong>
          <small>{expChange === null ? t("expenseHint") : t("vsLastMonth", { sign: expChange > 0 ? "+" : "", p: expChange })}</small></article>
        <article className="stat-card"><div className="stat-head"><Target size={18} aria-hidden /> {t("netLabel")}</div><strong className={totals.net < 0 ? "danger-text" : ""}>{signedIdr(totals.net)}</strong><small>{t("netHint")}</small></article>
      </section>

      <section className="content-grid">
        <article className="panel">
          <PanelHead title={t("overview")} sub={t("overviewSub")} action={<span className="tag">{fmtMonth(month, lang, true).toUpperCase()}</span>} />
          {cats.length ? cats.slice(0, 6).map((x) => (
            <div className="category-row" key={x.id}>
              <span className="cat-name"><CatIcon name={x.icon} size={15} /> {tr(x.name, lang)}</span>
              <div className="bar"><i style={{ width: `${(x.total / maxCat) * 100}%` }} /></div>
              <b>{idr(x.total)}</b>
            </div>
          )) : <Empty>{t("noExpenses")}</Empty>}
        </article>

        <article className="panel quick-panel">
          <PanelHead title={t("quick")} sub={t("quickSub")} />
          <button className="quick-action" onClick={() => open.tx({ mode: "expense" })}><span className="quick-icon"><ArrowUpRight size={18} /></span><span><b>{t("addExpense")}</b><small>{t("addExpenseSub")}</small></span><Plus size={18} aria-hidden /></button>
          <button className="quick-action" onClick={() => open.tx({ mode: "income" })}><span className="quick-icon"><ArrowDownLeft size={18} /></span><span><b>{t("addIncome")}</b><small>{t("addIncomeSub")}</small></span><Plus size={18} aria-hidden /></button>
          <button className="quick-action" onClick={() => open.tx({ mode: "transfer" })}><span className="quick-icon"><ArrowLeftRight size={18} /></span><span><b>{t("addTransfer")}</b><small>{t("addTransferSub")}</small></span><Plus size={18} aria-hidden /></button>
          <div className="mascot-note"><img src="/wilo-mascot.webp" alt="" width={64} height={64} /><p>{t("mascotNote")}</p></div>
        </article>

        <article className="panel">
          <PanelHead title={t("recent")} sub={t("recentSub")} action={<button className="text-btn" onClick={() => go("transactions")}>{t("seeAll")} →</button>} />
          {items.length ? items.map((i) => <ItemRow key={i.type + (i.type === "tx" ? i.tx.id : i.tr.id)} c={c} item={i} onOpen={() => openItem(open, i)} />) : <Empty>{t("noTx")}</Empty>}
        </article>

        <div className="stack">
          {!c.plan.premium ? <Locked c={c} compact feature={`${t("budgets")} & ${t("bills")}`} onUpgrade={c.openPremium} /> : <>
          <article className="panel">
            <PanelHead title={t("budgetOverview")} action={<button className="text-btn" onClick={() => go("budgets")}>{t("seeAll")} →</button>} />
            {budgets.length ? budgets.slice(0, 3).map((b) => {
              const spent = budgetSpent(b, d);
              return (
                <div className="mini-budget" key={b.id}>
                  <div className="row-between"><b>{tr(b.name, lang)}</b><small>{idr(spent)} / {idr(b.amount_limit)}</small></div>
                  <Progress value={pct(spent, b.amount_limit)} tone={budgetTone(spent, b.amount_limit)} />
                </div>
              );
            }) : <Empty>{t("noBudgets")} <button className="text-btn inline" onClick={() => open.budget({})}>+ {t("addBudget")}</button></Empty>}
          </article>
          <article className="panel">
            <PanelHead title={t("upcoming")} sub={t("upcomingSub")} action={<button className="text-btn" onClick={() => go("bills")}>{t("seeAll")} →</button>} />
            {upcoming.length ? upcoming.map((b) => <BillRow key={b.id} c={c} bill={b} open={open} compact />) : <Empty>{t("noUpcoming")}</Empty>}
          </article>
          </>}
          <article className="panel">
            <PanelHead title={t("savings")} action={<button className="text-btn" onClick={() => go("savings")}>{t("seeAll")} →</button>} />
            {d.savings_goals.length ? d.savings_goals.slice(0, 3).map((g) => (
              <div className="mini-budget" key={g.id}>
                <div className="row-between"><b>{tr(g.name, lang)}</b><small>{pct(g.current_amount, g.target_amount)}%</small></div>
                <Progress value={pct(g.current_amount, g.target_amount)} />
              </div>
            )) : <Empty>{t("noGoals")}</Empty>}
          </article>
        </div>
      </section>
    </>
  );
}

/* ======================= Transactions ======================= */
export function Transactions({ c, month, open }: ViewProps) {
  const { w, t, lang } = c;
  const all = useItems(c);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | Kind | "transfer">("all");
  const [acc, setAcc] = useState("");
  const [cat, setCat] = useState("");
  const query = q.trim().toLowerCase();

  const items = all.filter((i) => {
    if (monthKey(i.at) !== month) return false;
    if (type === "transfer" && i.type !== "transfer") return false;
    if ((type === "income" || type === "expense") && (i.type !== "tx" || i.tx.kind !== type)) return false;
    if (acc && !(i.type === "tx" ? i.tx.account_id === acc : i.tr.from_account_id === acc || i.tr.to_account_id === acc)) return false;
    if (cat && (i.type !== "tx" || i.tx.category_id !== cat)) return false;
    if (query) {
      const text = i.type === "tx"
        ? [i.tx.title, tr(i.tx.title, lang), i.tx.note, tr(w.data.categories.find((x) => x.id === i.tx.category_id)?.name, lang), String(i.tx.amount)].join(" ")
        : [i.tr.note, t("transfer"), String(i.tr.amount)].join(" ");
      if (!text.toLowerCase().includes(query)) return false;
    }
    return true;
  });

  const groups: { key: string; items: Item[]; net: number }[] = [];
  for (const i of items) {
    const key = dateKey(i.at);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) { g = { key, items: [], net: 0 }; groups.push(g); }
    g.items.push(i);
    if (i.type === "tx") g.net += i.tx.kind === "income" ? i.tx.amount : -i.tx.amount;
  }
  const totals = monthTotals(w.data.transactions, month);
  const yest = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return dateKey(d.toISOString()); })();
  const dayLabel = (k: string) => k === today() ? t("today") : k === yest ? t("yesterday") : fmtDate(k, lang, { weekday: "long", day: "numeric", month: "long" });

  return (
    <section className="panel page-panel">
      <PanelHead title={t("transactions")} sub={`${t("txCount", { n: items.length })} · +${idr(totals.income)} · −${idr(totals.expense)}`}
        action={<button className="primary hide-mobile" onClick={() => open.tx({ mode: "expense" })}><Plus size={16} /> {t("addTx")}</button>} />
      <div className="filters">
        <div className="search"><Search size={16} aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} /></div>
        <div className="chips scroll">
          {(["all", "expense", "income", "transfer"] as const).map((k) => (
            <button key={k} className={`chip ${type === k ? "chosen" : ""}`} onClick={() => setType(k)}>{k === "all" ? t("allTypes") : t(k)}</button>
          ))}
        </div>
        <div className="form-two tight">
          <select value={acc} onChange={(e) => setAcc(e.target.value)} aria-label={t("account")}>
            <option value="">{t("allAccounts")}</option>
            {w.data.accounts.map((a) => <option key={a.id} value={a.id}>{tr(a.name, lang)}</option>)}
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t("category")}>
            <option value="">{t("allCategories")}</option>
            {w.data.categories.map((x) => <option key={x.id} value={x.id}>{tr(x.name, lang)} · {t(x.kind)}</option>)}
          </select>
        </div>
      </div>
      {groups.length ? groups.map((g) => (
        <div className="day-group" key={g.key}>
          <div className="day-head"><span>{dayLabel(g.key)}</span><span className={g.net >= 0 ? "income" : ""}>{g.net >= 0 ? "+" : "−"} {idr(g.net)}</span></div>
          {g.items.map((i) => <ItemRow key={i.type + (i.type === "tx" ? i.tx.id : i.tr.id)} c={c} item={i} showDate={false} onOpen={() => openItem(open, i)} />)}
        </div>
      )) : <Empty mascot>{all.length ? t("noResults") : t("noTx")}</Empty>}
    </section>
  );
}

/* ======================= Budgets ======================= */
export function Budgets({ c, month, open }: ViewProps) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const list = budgetsForMonth(w.data, month);
  const rows = list.map((b) => ({ b, spent: budgetSpent(b, w.data) })).sort((a, b) => pct(b.spent, b.b.amount_limit) - pct(a.spent, a.b.amount_limit));
  const totalLimit = list.filter((b) => b.category_id).reduce((s, b) => s + b.amount_limit, 0);
  const totalSpent = rows.filter((r) => r.b.category_id).reduce((s, r) => s + r.spent, 0);

  async function copyLast() {
    const prev = budgetsForMonth(w.data, shiftMonth(month, -1));
    if (!prev.length) return toast(t("nothingToCopy"), "error");
    let n = 0;
    for (const b of prev) {
      if (list.some((x) => x.category_id === b.category_id && x.name === b.name)) continue;
      if (await w.save("budgets", { name: b.name, category_id: b.category_id, amount_limit: b.amount_limit, period_month: month + "-01" })) n++;
    }
    toast(t("copied", { n }));
  }
  async function del(b: Budget) {
    if (await confirm({ message: t("deleteConfirm", { name: tr(b.name, lang) }), confirmLabel: t("yesDelete"), danger: true })) {
      if (await w.remove("budgets", b.id)) toast(t("deleted"));
    }
  }

  return (
    <section className="panel page-panel">
      <PanelHead title={t("budgets")} sub={fmtMonth(month, lang)} action={
        <div className="actions">
          <button className="ghost" onClick={copyLast}><Copy size={15} /> <span className="hide-mobile">{t("copyLastMonth")}</span></button>
          <button className="primary" onClick={() => open.budget({})}><Plus size={16} /> {t("addBudget")}</button>
        </div>} />
      {totalLimit > 0 && (
        <div className="summary-box">
          <div className="row-between"><span>{t("totalBudget")}</span><b>{idr(totalSpent)} / {idr(totalLimit)}</b></div>
          <Progress value={pct(totalSpent, totalLimit)} tone={budgetTone(totalSpent, totalLimit)} />
        </div>
      )}
      {rows.length ? <div className="card-grid">{rows.map(({ b, spent }) => {
        const cat = w.data.categories.find((x) => x.id === b.category_id);
        const tone = budgetTone(spent, b.amount_limit);
        const diff = b.amount_limit - spent;
        return (
          <article className={`item-card ${tone}`} key={b.id}>
            <div className="item-top">
              <span className="tx-icon"><CatIcon name={cat?.icon} /></span>
              <div className="grow"><b>{tr(b.name, lang)}</b><small>{cat ? tr(cat.name, lang) : t("allSpending")}</small></div>
              <strong>{pct(spent, b.amount_limit)}%</strong>
            </div>
            <Progress value={pct(spent, b.amount_limit)} tone={tone} />
            <div className="row-between small"><span>{t("spent")} {idr(spent)} / {idr(b.amount_limit)}</span><b className={diff < 0 ? "danger-text" : ""}>{diff >= 0 ? t("left", { amount: idr(diff) }) : t("over", { amount: idr(-diff) })}</b></div>
            <div className="item-actions">
              <button className="text-btn" onClick={() => open.budget({ budget: b })}><Pencil size={13} /> {t("edit")}</button>
              <button className="text-btn" onClick={() => del(b)}><Trash2 size={13} /> {t("delete")}</button>
            </div>
          </article>
        );
      })}</div> : <Empty mascot>{t("noBudgets")}</Empty>}
    </section>
  );
}

/* ======================= Savings goals ======================= */
export function Savings({ c, open }: ViewProps) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  async function del(g: Goal) {
    if (await confirm({ message: t("deleteConfirm", { name: tr(g.name, lang) }), confirmLabel: t("yesDelete"), danger: true })) {
      if (await w.remove("savings_goals", g.id)) toast(t("deleted"));
    }
  }
  return (
    <section className="panel page-panel">
      <PanelHead title={t("savings")} sub={t("sub_savings")} action={<button className="primary" onClick={() => open.goal({})}><Plus size={16} /> {t("addGoal")}</button>} />
      {w.data.savings_goals.length ? <div className="card-grid">{w.data.savings_goals.map((g) => {
        const p = pct(g.current_amount, g.target_amount);
        const left = g.target_amount - g.current_amount;
        const months = g.target_date ? monthsBetween(today(), g.target_date) : null;
        let hint = "";
        if (left <= 0) hint = t("goalReached");
        else if (g.target_date && g.target_date < today()) hint = t("deadlinePassed");
        else if (months !== null) hint = t("perMonthNeeded", { amount: idr(Math.ceil(left / Math.max(1, months))) });
        else hint = t("remaining", { amount: idr(left) });
        return (
          <article className={`item-card ${left <= 0 ? "done" : ""}`} key={g.id}>
            <div className="item-top">
              <span className="tx-icon"><Target size={18} /></span>
              <div className="grow"><b>{tr(g.name, lang)}</b><small>{g.target_date ? t("byDate", { date: fmtDate(g.target_date, lang) }) : "—"}</small></div>
              <strong>{Math.min(100, p)}%</strong>
            </div>
            <Progress value={p} tone={left <= 0 ? "ok" : undefined} />
            <div className="row-between small"><span>{idr(g.current_amount)} / {idr(g.target_amount)}</span></div>
            <p className="hint strong">{hint}</p>
            <div className="item-actions">
              <button className="primary small" onClick={() => open.savings(g)}><Plus size={14} /> {t("addSavings")}</button>
              <button className="text-btn" onClick={() => open.goal({ goal: g })}><Pencil size={13} /> {t("edit")}</button>
              <button className="text-btn" onClick={() => del(g)}><Trash2 size={13} /> {t("delete")}</button>
            </div>
          </article>
        );
      })}</div> : <Empty mascot>{t("noGoals")}</Empty>}
    </section>
  );
}

/* ======================= Bills & recurring ======================= */
function BillRow({ c, bill, open, compact: small = false }: { c: Ctx; bill: Bill; open: Openers; compact?: boolean }) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const days = daysBetween(today(), bill.due_date);
  const status = bill.is_paid ? t("paid") : days < 0 ? t("overdue", { n: -days }) : days === 0 ? t("dueToday") : t("dueIn", { n: days });
  const tone = bill.is_paid ? "ok" : days < 0 ? "danger" : days <= 3 ? "warn" : "";
  async function del() {
    if (await confirm({ message: t("deleteConfirm", { name: tr(bill.name, lang) }), confirmLabel: t("yesDelete"), danger: true })) {
      if (await w.remove("bills", bill.id)) toast(t("deleted"));
    }
  }
  return (
    <div className="bill-row">
      <div className="grow">
        <b>{tr(bill.name, lang)}</b>
        <small>{fmtDate(bill.due_date, lang, { day: "numeric", month: "short" })} · {t(`rec_${bill.recurrence}`)} · <span className={`status ${tone}`}>{status}</span></small>
      </div>
      <strong>{idr(bill.amount)}</strong>
      {!bill.is_paid && <button className="primary small" onClick={() => open.pay(bill)}><CheckCircle2 size={14} /> <span className={small ? "sr-only" : "hide-mobile"}>{t("markPaid")}</span></button>}
      {!small && <>
        <button className="icon-btn sm" aria-label={t("edit")} onClick={() => open.bill({ bill })}><Pencil size={14} /></button>
        <button className="icon-btn sm" aria-label={t("delete")} onClick={del}><Trash2 size={14} /></button>
      </>}
    </div>
  );
}

export function Bills({ c, open }: ViewProps) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const [tab, setTab] = useState<"bills" | "recurring">("bills");
  const [showPaid, setShowPaid] = useState(false);
  const bills = [...w.data.bills].filter((b) => showPaid || !b.is_paid).sort((a, b) => Number(a.is_paid) - Number(b.is_paid) || a.due_date.localeCompare(b.due_date));
  async function delRec(r: Recurring) {
    if (await confirm({ message: t("deleteConfirm", { name: tr(r.title, lang) }), confirmLabel: t("yesDelete"), danger: true })) {
      if (await w.remove("recurring_transactions", r.id)) toast(t("deleted"));
    }
  }
  return (
    <section className="panel page-panel">
      <div className="tabs">
        <button className={tab === "bills" ? "chosen" : ""} onClick={() => setTab("bills")}>{t("billsTab")}</button>
        <button className={tab === "recurring" ? "chosen" : ""} onClick={() => setTab("recurring")}>{t("recurringTab")}</button>
      </div>
      {tab === "bills" ? (
        <>
          <PanelHead title={t("billsTab")} action={<button className="primary" onClick={() => open.bill({})}><Plus size={16} /> {t("addBill")}</button>} />
          {w.data.bills.some((b) => b.is_paid) && <label className="check"><input type="checkbox" checked={showPaid} onChange={(e) => setShowPaid(e.target.checked)} /> {t("showPaid")}</label>}
          {bills.length ? bills.map((b) => <BillRow key={b.id} c={c} bill={b} open={open} />) : <Empty mascot>{t("noBills")}</Empty>}
        </>
      ) : (
        <>
          <PanelHead title={t("recurringTab")} sub={t("recurringHint")} action={<button className="primary" onClick={() => open.recurring({})}><Plus size={16} /> {t("add")}</button>} />
          {w.data.recurring_transactions.length ? w.data.recurring_transactions.map((r) => {
            const cat = w.data.categories.find((x) => x.id === r.category_id);
            return (
              <div className={`bill-row ${r.is_active ? "" : "muted"}`} key={r.id}>
                <span className={`tx-icon ${r.kind}`}><CatIcon name={cat?.icon} size={17} /></span>
                <div className="grow">
                  <b>{tr(r.title, lang)}</b>
                  <small>{t(`rec_${r.cadence}`)} · {t("nextRun")}: {fmtDate(r.next_run, lang, { day: "numeric", month: "short", year: "numeric" })} · {r.is_active ? t("active") : t("paused")}</small>
                </div>
                <strong className={r.kind}>{r.kind === "income" ? "+" : "−"} {idr(r.amount)}</strong>
                <button className="icon-btn sm" aria-label={r.is_active ? t("pause") : t("resume")} onClick={() => w.save("recurring_transactions", { is_active: !r.is_active }, r.id)}>{r.is_active ? <Pause size={14} /> : <Play size={14} />}</button>
                <button className="icon-btn sm" aria-label={t("edit")} onClick={() => open.recurring({ item: r })}><Pencil size={14} /></button>
                <button className="icon-btn sm" aria-label={t("delete")} onClick={() => delRec(r)}><Trash2 size={14} /></button>
              </div>
            );
          }) : <Empty mascot>{t("noRecurring")}</Empty>}
        </>
      )}
    </section>
  );
}

/* ======================= Reports ======================= */
function exportCsv(c: Ctx, month?: string) {
  const { w, t, lang } = c;
  const acc = (id: string) => tr(w.data.accounts.find((a) => a.id === id)?.name, lang);
  const catName = (id: string) => tr(w.data.categories.find((a) => a.id === id)?.name, lang);
  const rows: (string | number)[][] = [[t("date"), t("type"), t("txTitle"), t("category"), t("account"), t("amount"), t("note")]];
  const txs = month ? txInMonth(w.data.transactions, month) : w.data.transactions;
  for (const x of [...txs].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)))
    rows.push([dateKey(x.occurred_at), t(x.kind), tr(x.title, lang), catName(x.category_id), acc(x.account_id), x.kind === "income" ? x.amount : -x.amount, x.note || ""]);
  for (const x of w.data.transfers.filter((x) => !month || monthKey(x.occurred_at) === month))
    rows.push([dateKey(x.occurred_at), t("transfer"), x.note || t("transfer"), "", `${acc(x.from_account_id)} → ${acc(x.to_account_id)}`, x.amount, ""]);
  downloadFile(`wilo-${month || "semua"}.csv`, toCsv(rows));
}

export function Reports({ c, month }: ViewProps) {
  const { w, t, lang } = c;
  const d = w.data;
  const totals = monthTotals(d.transactions, month);
  const cats = spendingByCategory(d, month);
  const rate = totals.income > 0 ? Math.round((totals.net / totals.income) * 100) : 0;
  const daysInMonth = month === thisMonth() ? new Date().getDate() : new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const trend = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5);
    const x = monthTotals(d.transactions, m);
    return { m: fmtMonth(m, lang, true), [t("income")]: x.income, [t("expense")]: x.expense };
  });
  const top = txInMonth(d.transactions, month).filter((x) => x.kind === "expense").sort((a, b) => b.amount - a.amount).slice(0, 5);

  return (
    <>
      <section className="stats">
        <article className="stat-card"><div className="stat-head">{t("incomeLabel")}</div><strong className="income">{idr(totals.income)}</strong><small>{fmtMonth(month, lang)}</small></article>
        <article className="stat-card"><div className="stat-head">{t("expenseLabel")}</div><strong>{idr(totals.expense)}</strong><small>{t("dailyAvg")}: {idr(totals.expense / Math.max(1, daysInMonth))}</small></article>
        <article className="stat-card"><div className="stat-head">{t("netLabel")}</div><strong className={totals.net < 0 ? "danger-text" : ""}>{signedIdr(totals.net)}</strong><small>{t("netHint")}</small></article>
        <article className="stat-card"><div className="stat-head">{t("savingsRate").toUpperCase()}</div><strong className={rate < 0 ? "danger-text" : ""}>{rate}%</strong><small>{t("savingsRateHint")}</small></article>
      </section>
      <section className="content-grid">
        <article className="panel wide">
          <PanelHead title={t("sixMonths")} sub={t("sixMonthsSub")} />
          <div className="chart">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={trend} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#ebe8e2" />
                <XAxis dataKey="m" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickFormatter={(v) => compact(Number(v), lang)} tickLine={false} axisLine={false} fontSize={11} width={48} />
                <Tooltip formatter={(v) => idr(Number(v))} cursor={{ fill: "#f1efea" }} contentStyle={{ borderRadius: 12, border: "1px solid #dedbd5", fontSize: 12 }} />
                <Bar dataKey={t("income")} fill="#5f8f6f" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey={t("expense")} fill="#171717" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
        <article className="panel">
          <PanelHead title={t("byCategory")} sub={fmtMonth(month, lang)} />
          {cats.length ? cats.map((x) => (
            <div className="category-row" key={x.id}>
              <span className="cat-name"><CatIcon name={x.icon} size={15} /> {tr(x.name, lang)}</span>
              <div className="bar"><i style={{ width: `${pct(x.total, totals.expense)}%` }} /></div>
              <b>{pct(x.total, totals.expense)}% · {idr(x.total)}</b>
            </div>
          )) : <Empty>{t("noExpenses")}</Empty>}
        </article>
        <article className="panel">
          <PanelHead title={t("topExpenses")} />
          {top.length ? top.map((x) => <ItemRow key={x.id} c={c} item={{ type: "tx", tx: x, at: x.occurred_at }} onOpen={() => undefined} />) : <Empty>{t("noExpenses")}</Empty>}
          <div className="export-row">
            <button className="ghost" onClick={() => exportCsv(c, month)}><Download size={15} /> {t("exportMonth")}</button>
            <button className="ghost" onClick={() => exportCsv(c)}><Download size={15} /> {t("exportAll")}</button>
          </div>
        </article>
      </section>
    </>
  );
}

/* ======================= Categories ======================= */
export function Categories({ c, open }: ViewProps) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const [kind, setKind] = useState<Kind>("expense");
  const usage = useMemo(() => {
    const u: Record<string, number> = {};
    for (const x of w.data.transactions) u[x.category_id] = (u[x.category_id] || 0) + 1;
    return u;
  }, [w.data.transactions]);
  async function del(x: Category) {
    const n = usage[x.id] || 0;
    if (n) return toast(t("categoryInUse", { n }), "error");
    if (await confirm({ message: t("deleteConfirm", { name: tr(x.name, lang) }), confirmLabel: t("yesDelete"), danger: true })) {
      if (await w.remove("categories", x.id)) toast(t("deleted"));
    }
  }
  const list = w.data.categories.filter((x) => x.kind === kind);
  return (
    <section className="panel page-panel">
      <div className="tabs">
        <button className={kind === "expense" ? "chosen" : ""} onClick={() => setKind("expense")}>{t("expense")}</button>
        <button className={kind === "income" ? "chosen" : ""} onClick={() => setKind("income")}>{t("income")}</button>
      </div>
      <PanelHead title={t("categories")} sub={`${list.length}`} action={<button className="primary" onClick={() => open.category({ kind })}><Plus size={16} /> {t("addCategory")}</button>} />
      {list.length ? <div className="cat-list">{list.map((x) => (
        <div className="cat-item" key={x.id}>
          <span className={`tx-icon ${x.kind}`}><CatIcon name={x.icon} /></span>
          <div className="grow"><b>{tr(x.name, lang)}</b><small>{t("usedTimes", { n: usage[x.id] || 0 })}</small></div>
          <button className="icon-btn sm" aria-label={t("edit")} onClick={() => open.category({ category: x })}><Pencil size={14} /></button>
          <button className="icon-btn sm" aria-label={t("delete")} onClick={() => del(x)}><Trash2 size={14} /></button>
        </div>
      ))}</div> : <Empty mascot>{t("noCategories")}</Empty>}
    </section>
  );
}

/* ======================= Accounts ======================= */
export function Accounts({ c, open }: ViewProps) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const balances = accountBalances(w.data);
  const total = Object.values(balances).reduce((s, v) => s + v, 0);
  async function del(a: Account) {
    const used = w.data.transactions.some((x) => x.account_id === a.id) || w.data.transfers.some((x) => x.from_account_id === a.id || x.to_account_id === a.id);
    if (used) return toast(t("accountInUse"), "error");
    if (await confirm({ message: t("deleteConfirm", { name: tr(a.name, lang) }), confirmLabel: t("yesDelete"), danger: true })) {
      if (await w.remove("accounts", a.id)) toast(t("deleted"));
    }
  }
  return (
    <section className="panel page-panel">
      <PanelHead title={t("accounts")} sub={t("sub_accounts")} action={
        <div className="actions">
          {w.data.accounts.length > 1 && <button className="ghost" onClick={() => open.tx({ mode: "transfer" })}><ArrowLeftRight size={15} /> <span className="hide-mobile">{t("transfer")}</span></button>}
          <button className="primary" onClick={() => open.account({})}><Plus size={16} /> {t("addAccount")}</button>
        </div>} />
      {w.data.accounts.length > 0 && <div className="summary-box dark"><span>{t("netWorth")}</span><b>{signedIdr(total)}</b></div>}
      {w.data.accounts.length ? <div className="card-grid">{w.data.accounts.map((a) => {
        const I = ACCOUNT_ICONS[a.account_type] || CircleDot;
        const bal = balances[a.id] ?? 0;
        return (
          <article className="item-card" key={a.id}>
            <div className="item-top">
              <span className="tx-icon"><I size={18} /></span>
              <div className="grow"><b>{tr(a.name, lang)}</b><small>{t(`type_${a.account_type}`)}</small></div>
            </div>
            <strong className={`big-amount ${bal < 0 ? "danger-text" : ""}`}>{signedIdr(bal)}</strong>
            <small className="hint">{t("openingBalance")}: {idr(a.opening_balance)}</small>
            <div className="item-actions">
              <button className="text-btn" onClick={() => open.account({ account: a })}><Pencil size={13} /> {t("edit")}</button>
              <button className="text-btn" onClick={() => del(a)}><Trash2 size={13} /> {t("delete")}</button>
            </div>
          </article>
        );
      })}</div> : <Empty mascot>{t("noAccounts")}</Empty>}
    </section>
  );
}

/* ======================= Settings ======================= */
export function Settings({ c }: ViewProps) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const [name, setName] = useState(w.profile?.display_name || "");
  const [pw, setPw] = useState("");
  async function saveName(e: FormEvent) {
    e.preventDefault();
    if (await w.updateProfile({ display_name: name.trim() || null })) toast(t("saved"));
  }
  async function changePw(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast(t("errWeakPassword"), "error");
    const { error } = await w.supabase.auth.updateUser({ password: pw });
    if (error) toast(error.message, "error"); else { toast(t("passwordUpdated")); setPw(""); }
  }
  return (
    <section className="settings-grid">
      <article className="panel">
        <PanelHead title={t("profile")} />
        <p className="hint"><User size={13} /> {w.demo ? t("demoUser") : t("signedInAs", { email: w.session?.user?.email || "" })}</p>
        <form onSubmit={saveName} className="inline-form">
          <Field label={t("displayName")}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nicknamePh")} maxLength={40} /></Field>
          <button className="primary">{t("save")}</button>
        </form>
        {!w.demo && (
          <form onSubmit={changePw} className="inline-form">
            <Field label={t("changePassword")}><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t("passwordPh")} minLength={8} autoComplete="new-password" /></Field>
            <button className="ghost"><KeyRound size={15} /> {t("save")}</button>
          </form>
        )}
      </article>
      <article className="panel">
        <PanelHead title={t("language")} />
        <div className="seg big">
          <button className={lang === "id" ? "chosen" : ""} onClick={() => w.setLang("id")}><Globe size={15} /> Bahasa Indonesia</button>
          <button className={lang === "en" ? "chosen" : ""} onClick={() => w.setLang("en")}><Globe size={15} /> English</button>
        </div>
        <Field label={t("currency")}><input value="IDR — Rupiah" disabled /></Field>
      </article>
      <article className="panel">
        <PanelHead title={`${t("plan")}: ${c.plan.premium ? t("premium") : t("planFree")}`} />
        <PlanLine c={c} plan={c.plan} />
        {c.plan.status !== "demo" && <button className="primary" style={{ marginTop: 12 }} onClick={c.openPremium}>{c.plan.status === "active" ? t("premiumTitle") : t("upgrade")}</button>}
      </article>
      <article className="panel">
        <PanelHead title={t("data")} />
        <div className="stack-buttons">
          <button className="ghost" onClick={() => (c.plan.premium ? exportCsv(c) : c.openPremium())}><Download size={15} /> {t("exportAll")}{!c.plan.premium && ` · ${t("premium")}`}</button>
          {w.demo && <button className="ghost" onClick={async () => { if (await confirm({ message: t("resetDemoConfirm") })) { w.resetDemo(); toast(t("demoReset")); } }}><RotateCcw size={15} /> {t("resetDemo")}</button>}
          {w.demo
            ? <button className="ghost" onClick={w.exitDemo}><LogOut size={15} /> {t("exitDemo")}</button>
            : <button className="ghost danger-text" onClick={w.signOut}><LogOut size={15} /> {t("signout")}</button>}
        </div>
      </article>
      <article className="panel">
        <PanelHead title={t("aboutWilo")} />
        <p className="hint"><Info size={13} /> {t("aboutText")}</p>
        <p className="hint">{t("version")} 2.0</p>
      </article>
    </section>
  );
}
