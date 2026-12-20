"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import type { Wilo } from "@/lib/useWilo";
import type { T } from "@/lib/i18n";
import { tr } from "@/lib/i18n";
import type { Account, AccountType, Bill, Budget, Cadence, Category, Goal, Kind, Lang, Recurrence, Recurring, Transfer, Tx } from "@/lib/types";
import { addCadence, dateKey, idr, parseMoney, thisMonth, toTimestamp, today } from "@/lib/format";
import { Field, ICONS, MoneyInput, QuickAmounts, Sheet, useUi } from "./ui";
import { SmartBox, useHistory } from "./smart";
import { guessCategory, parseSmart, type Draft } from "@/lib/smartInput";
import type { Plan } from "@/lib/premium";

export type Ctx = { w: Wilo; t: T; lang: Lang; plan: Plan; openPremium: () => void };

/* ======================= Transaction / transfer ======================= */
export type TxMode = "expense" | "income" | "transfer";
export type TxSheetState = { mode: TxMode; tx?: Tx; transfer?: Transfer; text?: string } | null;

export function TxSheet({ c, state, onClose }: { c: Ctx; state: TxSheetState; onClose: () => void }) {
  const { w, t, lang } = c;
  const { confirm, toast } = useUi();
  const [mode, setMode] = useState<TxMode>("expense");
  const [f, setF] = useState({ title: "", amount: "", account_id: "", to_account_id: "", category_id: "", date: today(), note: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [catAuto, setCatAuto] = useState(false);
  const [filled, setFilled] = useState(false);
  const editingId = state?.tx?.id || state?.transfer?.id;
  const history = useHistory(c);

  function applyDraft(d: Draft) {
    setMode(d.mode);
    setF((p) => ({
      ...p,
      title: d.title,
      amount: d.amount ? String(d.amount) : p.amount,
      account_id: d.account_id || p.account_id,
      to_account_id: d.mode === "transfer" ? (d.to_account_id || p.to_account_id) : p.to_account_id,
      category_id: d.category_id,
      date: d.date,
    }));
    setCatAuto(!!d.category_id);
    setFilled(true);
    setError("");
  }

  useEffect(() => {
    if (!state) return;
    setError("");
    setCatAuto(false);
    setFilled(false);
    const accs = w.data.accounts;
    if (state.tx) {
      const x = state.tx;
      setMode(x.kind);
      setF({ title: x.title, amount: String(x.amount), account_id: x.account_id, to_account_id: "", category_id: x.category_id, date: dateKey(x.occurred_at), note: x.note || "" });
    } else if (state.transfer) {
      const x = state.transfer;
      setMode("transfer");
      setF({ title: "", amount: String(x.amount), account_id: x.from_account_id, to_account_id: x.to_account_id, category_id: "", date: dateKey(x.occurred_at), note: x.note || "" });
    } else {
      setMode(state.mode);
      setF({ title: "", amount: "", account_id: accs[0]?.id || "", to_account_id: accs[1]?.id || "", category_id: "", date: today(), note: "" });
      if (state.text && c.plan.premium) {
        const d = parseSmart(state.text, accs, w.data.categories, history);
        if (d.amount) applyDraft(d);
      }
    }
  }, [state, w.data.accounts]); // eslint-disable-line react-hooks/exhaustive-deps

  // Premium: pick the category from the description while the user hasn't chosen one
  function setTitle(v: string) {
    setF((p) => {
      const next = { ...p, title: v };
      if (c.plan.premium && mode !== "transfer" && (!p.category_id || catAuto) && v.trim().length >= 3) {
        const g = guessCategory(v, mode as Kind, w.data.categories, history);
        const other = w.data.categories.find((x) => x.kind === mode && /^(lainnya|other)$/i.test(x.name))?.id;
        if (g && g !== other) { next.category_id = g; setCatAuto(true); }
      }
      return next;
    });
  }

  const cats = w.data.categories.filter((x) => x.kind === mode);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const amount = parseMoney(f.amount);
    if (!w.data.accounts.length) return setError(t("needAccount"));
    if (amount <= 0) return setError(t("invalidAmount"));
    setBusy(true);
    let ok: boolean;
    if (mode === "transfer") {
      if (w.data.accounts.length < 2) { setBusy(false); return setError(t("needTwoAccounts")); }
      if (!f.account_id || !f.to_account_id || f.account_id === f.to_account_id) { setBusy(false); return setError(t("sameAccount")); }
      const payload = { from_account_id: f.account_id, to_account_id: f.to_account_id, amount, occurred_at: toTimestamp(f.date), note: f.note.trim() || null };
      if (state?.tx) { await w.remove("transactions", state.tx.id); ok = await w.save("transfers", payload); }
      else ok = await w.save("transfers", payload, state?.transfer?.id);
    } else {
      if (!f.account_id || !f.category_id) { setBusy(false); return setError(t("completeForm")); }
      const cat = w.data.categories.find((x) => x.id === f.category_id);
      const payload = { title: f.title.trim() || tr(cat?.name, lang) || t(mode), amount, kind: mode as Kind, account_id: f.account_id, category_id: f.category_id, occurred_at: toTimestamp(f.date), note: f.note.trim() || null };
      if (state?.transfer) { await w.remove("transfers", state.transfer.id); ok = await w.save("transactions", payload); }
      else ok = await w.save("transactions", payload, state?.tx?.id);
    }
    setBusy(false);
    if (ok) { toast(t("saved")); onClose(); }
  }

  async function del() {
    const name = state?.tx ? tr(state.tx.title, lang) : t("transfer");
    if (!(await confirm({ message: t("deleteConfirm", { name }), confirmLabel: t("yesDelete"), danger: true }))) return;
    const ok = state?.tx ? await w.remove("transactions", state.tx.id) : state?.transfer ? await w.remove("transfers", state.transfer.id) : false;
    if (ok) { toast(t("deleted")); onClose(); }
  }

  const title = editingId ? (mode === "transfer" ? t("editTransfer") : t("editTx")) : t("addTx");
  return (
    <Sheet open={!!state} onClose={onClose} eyebrow={editingId ? undefined : t("newRecord")} title={title} closeLabel={t("close")}>
      <form onSubmit={submit} noValidate>
        {!editingId && <SmartBox c={c} onDraft={(d) => applyDraft(d)} onUpgrade={() => { onClose(); c.openPremium(); }} initial={state?.text || ""} />}
        {filled && <p className="form-msg ok">✨ {t("autoFilled")}</p>}
        <div className="kind-switch three" role="tablist">
          {(["expense", "income", "transfer"] as TxMode[]).map((m) => (
            <button type="button" role="tab" aria-selected={mode === m} key={m} className={mode === m ? "chosen" : ""}
              onClick={() => { setMode(m); set("category_id", ""); setCatAuto(false); }}>{t(m)}</button>
          ))}
        </div>
        <Field label={t("amount")}><MoneyInput value={f.amount} onChange={(v) => set("amount", v)} autoFocus={!editingId} /></Field>
        <QuickAmounts lang={lang} onPick={(n) => set("amount", String(parseMoney(f.amount) + n))} />
        {mode !== "transfer" ? (
          <>
            <Field label={t("txTitle")}><input value={f.title} onChange={(e) => setTitle(e.target.value)} placeholder={t("txTitlePh")} maxLength={80} /></Field>
            <Field label={catAuto ? `${t("category")} · ✨ ${t("autoCat")}` : t("category")}>
              <div className="cat-grid">
                {cats.map((x) => (
                  <button type="button" key={x.id} className={`cat-pick ${f.category_id === x.id ? "chosen" : ""}`} onClick={() => { set("category_id", x.id); setCatAuto(false); }}>
                    {(() => { const I = ICONS[x.icon] || ICONS.circle; return <I size={18} aria-hidden />; })()}
                    <span>{tr(x.name, lang)}</span>
                  </button>
                ))}
              </div>
            </Field>
            <div className="form-two">
              <Field label={t("account")}>
                <select value={f.account_id} onChange={(e) => set("account_id", e.target.value)}>
                  <option value="">{t("chooseAccount")}</option>
                  {w.data.accounts.map((a) => <option key={a.id} value={a.id}>{tr(a.name, lang)}</option>)}
                </select>
              </Field>
              <Field label={t("date")}><input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} required /></Field>
            </div>
          </>
        ) : (
          <>
            <div className="form-two">
              <Field label={t("fromAccount")}>
                <select value={f.account_id} onChange={(e) => set("account_id", e.target.value)}>
                  {w.data.accounts.map((a) => <option key={a.id} value={a.id}>{tr(a.name, lang)}</option>)}
                </select>
              </Field>
              <Field label={t("toAccount")}>
                <select value={f.to_account_id} onChange={(e) => set("to_account_id", e.target.value)}>
                  <option value="">{t("chooseAccount")}</option>
                  {w.data.accounts.filter((a) => a.id !== f.account_id).map((a) => <option key={a.id} value={a.id}>{tr(a.name, lang)}</option>)}
                </select>
              </Field>
            </div>
            <Field label={t("date")}><input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} required /></Field>
          </>
        )}
        <Field label={t("note")}><textarea value={f.note} onChange={(e) => set("note", e.target.value)} placeholder={t("notePh")} maxLength={300} /></Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="sheet-actions">
          {editingId && <button type="button" className="ghost danger-text" onClick={del}><Trash2 size={16} /> {t("delete")}</button>}
          <button className="primary grow" disabled={busy}>{mode === "transfer" ? t("saveTransfer") : t("saveTx")}</button>
        </div>
      </form>
    </Sheet>
  );
}

/* ======================= Account ======================= */
export function AccountSheet({ c, state, onClose }: { c: Ctx; state: { account?: Account } | null; onClose: () => void }) {
  const { w, t, lang } = c;
  const { toast } = useUi();
  const [f, setF] = useState({ name: "", account_type: "bank" as AccountType, opening_balance: "" });
  useEffect(() => {
    if (!state) return;
    const a = state.account;
    setF(a ? { name: a.name, account_type: a.account_type, opening_balance: String(a.opening_balance) } : { name: "", account_type: "bank", opening_balance: "" });
  }, [state]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    const ok = await w.save("accounts", { name: f.name.trim(), account_type: f.account_type, opening_balance: parseMoney(f.opening_balance), currency: "IDR" }, state?.account?.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  const types: AccountType[] = ["bank", "e_wallet", "cash", "credit_card", "other"];
  return (
    <Sheet open={!!state} onClose={onClose} title={state?.account ? t("editAccount") : t("addAccount")} closeLabel={t("close")}>
      <form onSubmit={submit}>
        <Field label={t("name")}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("accountNamePh")} required maxLength={40} autoFocus /></Field>
        <Field label={t("type")}>
          <div className="seg">
            {types.map((x) => <button type="button" key={x} className={f.account_type === x ? "chosen" : ""} onClick={() => setF({ ...f, account_type: x })}>{t(`type_${x}`)}</button>)}
          </div>
        </Field>
        <Field label={t("openingBalance")} hint={t("openingHint")}><MoneyInput value={f.opening_balance} onChange={(v) => setF({ ...f, opening_balance: v })} /></Field>
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}

/* ======================= Savings goal ======================= */
export function GoalSheet({ c, state, onClose }: { c: Ctx; state: { goal?: Goal } | null; onClose: () => void }) {
  const { w, t } = c;
  const { toast } = useUi();
  const [f, setF] = useState({ name: "", target_amount: "", current_amount: "", target_date: "" });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!state) return;
    setError("");
    const g = state.goal;
    setF(g ? { name: g.name, target_amount: String(g.target_amount), current_amount: String(g.current_amount), target_date: g.target_date || "" } : { name: "", target_amount: "", current_amount: "", target_date: "" });
  }, [state]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const target = parseMoney(f.target_amount);
    if (!f.name.trim()) return;
    if (target <= 0) return setError(t("invalidAmount"));
    const ok = await w.save("savings_goals", { name: f.name.trim(), target_amount: target, current_amount: parseMoney(f.current_amount), target_date: f.target_date || null }, state?.goal?.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  return (
    <Sheet open={!!state} onClose={onClose} title={state?.goal ? t("editGoal") : t("addGoal")} closeLabel={t("close")}>
      <form onSubmit={submit} noValidate>
        <Field label={t("name")}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("goalNamePh")} required maxLength={60} autoFocus /></Field>
        <Field label={t("targetAmount")}><MoneyInput value={f.target_amount} onChange={(v) => setF({ ...f, target_amount: v })} /></Field>
        <Field label={t("savedAmount")}><MoneyInput value={f.current_amount} onChange={(v) => setF({ ...f, current_amount: v })} /></Field>
        <Field label={t("targetDate")}><input type="date" value={f.target_date} min={today()} onChange={(e) => setF({ ...f, target_date: e.target.value })} /></Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}

export function SavingsSheet({ c, goal, onClose }: { c: Ctx; goal: Goal | null; onClose: () => void }) {
  const { w, t, lang } = c;
  const { toast } = useUi();
  const [amount, setAmount] = useState("");
  const [dir, setDir] = useState<1 | -1>(1);
  useEffect(() => { setAmount(""); setDir(1); }, [goal]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!goal) return;
    const n = parseMoney(amount);
    if (n <= 0) return;
    const ok = await w.save("savings_goals", { current_amount: Math.max(0, goal.current_amount + dir * n) }, goal.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  return (
    <Sheet open={!!goal} onClose={onClose} eyebrow={goal ? tr(goal.name, lang) : ""} title={dir === 1 ? t("addSavings") : t("withdrawSavings")} closeLabel={t("close")}>
      <form onSubmit={submit}>
        <div className="kind-switch">
          <button type="button" className={dir === 1 ? "chosen" : ""} onClick={() => setDir(1)}>{t("addSavings")}</button>
          <button type="button" className={dir === -1 ? "chosen" : ""} onClick={() => setDir(-1)}>{t("withdrawSavings")}</button>
        </div>
        <Field label={t("savingsAmount")}><MoneyInput value={amount} onChange={setAmount} autoFocus /></Field>
        <QuickAmounts lang={lang} onPick={(n) => setAmount(String(parseMoney(amount) + n))} />
        {goal && <p className="hint">{idr(goal.current_amount)} → {idr(Math.max(0, goal.current_amount + dir * parseMoney(amount)))} / {idr(goal.target_amount)}</p>}
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}

/* ======================= Budget ======================= */
export function BudgetSheet({ c, state, month, onClose }: { c: Ctx; state: { budget?: Budget } | null; month: string; onClose: () => void }) {
  const { w, t, lang } = c;
  const { toast } = useUi();
  const [f, setF] = useState({ name: "", category_id: "", amount_limit: "", month: thisMonth() });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!state) return;
    setError("");
    const b = state.budget;
    setF(b ? { name: b.name, category_id: b.category_id || "", amount_limit: String(b.amount_limit), month: b.period_month.slice(0, 7) } : { name: "", category_id: "", amount_limit: "", month });
  }, [state, month]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const limit = parseMoney(f.amount_limit);
    if (limit <= 0) return setError(t("invalidAmount"));
    const cat = w.data.categories.find((x) => x.id === f.category_id);
    const name = f.name.trim() || (cat ? tr(cat.name, lang) : t("allSpending"));
    const ok = await w.save("budgets", { name, category_id: f.category_id || null, amount_limit: limit, period_month: f.month + "-01" }, state?.budget?.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  return (
    <Sheet open={!!state} onClose={onClose} title={state?.budget ? t("editBudget") : t("addBudget")} closeLabel={t("close")}>
      <form onSubmit={submit} noValidate>
        <Field label={t("category")}>
          <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">{t("allSpending")}</option>
            {w.data.categories.filter((x) => x.kind === "expense").map((x) => <option key={x.id} value={x.id}>{tr(x.name, lang)}</option>)}
          </select>
        </Field>
        <Field label={t("limit")}><MoneyInput value={f.amount_limit} onChange={(v) => setF({ ...f, amount_limit: v })} autoFocus /></Field>
        <div className="form-two">
          <Field label={t("budgetName")}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("budgetNamePh")} maxLength={50} /></Field>
          <Field label={t("budgetMonth")}><input type="month" value={f.month} onChange={(e) => e.target.value && setF({ ...f, month: e.target.value })} /></Field>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}

/* ======================= Bill ======================= */
export function BillSheet({ c, state, onClose }: { c: Ctx; state: { bill?: Bill } | null; onClose: () => void }) {
  const { w, t } = c;
  const { toast } = useUi();
  const [f, setF] = useState({ name: "", amount: "", due_date: today(), recurrence: "monthly" as Recurrence });
  useEffect(() => {
    if (!state) return;
    const b = state.bill;
    setF(b ? { name: b.name, amount: String(b.amount), due_date: b.due_date, recurrence: b.recurrence } : { name: "", amount: "", due_date: today(), recurrence: "monthly" });
  }, [state]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    const ok = await w.save("bills", { name: f.name.trim(), amount: parseMoney(f.amount), due_date: f.due_date, recurrence: f.recurrence, ...(state?.bill ? {} : { is_paid: false }) }, state?.bill?.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  const recs: Recurrence[] = ["none", "weekly", "monthly", "yearly"];
  return (
    <Sheet open={!!state} onClose={onClose} title={state?.bill ? t("editBill") : t("addBill")} closeLabel={t("close")}>
      <form onSubmit={submit}>
        <Field label={t("name")}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("billNamePh")} required maxLength={60} autoFocus /></Field>
        <Field label={t("amount")}><MoneyInput value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></Field>
        <Field label={t("dueDate")}><input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} required /></Field>
        <Field label={t("repeat")}>
          <div className="seg">{recs.map((r) => <button type="button" key={r} className={f.recurrence === r ? "chosen" : ""} onClick={() => setF({ ...f, recurrence: r })}>{t(`rec_${r}`)}</button>)}</div>
        </Field>
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}

export function PayBillSheet({ c, bill, onClose }: { c: Ctx; bill: Bill | null; onClose: () => void }) {
  const { w, t, lang } = c;
  const { toast } = useUi();
  const billsCat = w.data.categories.find((x) => x.kind === "expense" && x.name === "Tagihan") || w.data.categories.find((x) => x.kind === "expense");
  const [record, setRecord] = useState(true);
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  useEffect(() => {
    if (!bill) return;
    setRecord(w.data.accounts.length > 0);
    setAccount(w.data.accounts[0]?.id || "");
    setCategory(billsCat?.id || "");
    setAmount(String(bill.amount));
  }, [bill]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!bill) return;
    if (record && account && category && parseMoney(amount) > 0) {
      const ok = await w.save("transactions", { title: bill.name, amount: parseMoney(amount), kind: "expense", account_id: account, category_id: category, occurred_at: toTimestamp(today()), note: null });
      if (!ok) return;
    }
    const patch = bill.recurrence === "none" ? { is_paid: true } : { due_date: addCadence(bill.due_date, bill.recurrence as Cadence), is_paid: false };
    const ok = await w.save("bills", patch, bill.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  return (
    <Sheet open={!!bill} onClose={onClose} eyebrow={bill ? tr(bill.name, lang) : ""} title={t("payBill")} closeLabel={t("close")}>
      <form onSubmit={submit}>
        <label className="check"><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /> {t("recordAsExpense")}</label>
        {record && (
          <>
            <Field label={t("amount")}><MoneyInput value={amount} onChange={setAmount} /></Field>
            <div className="form-two">
              <Field label={t("account")}>
                <select value={account} onChange={(e) => setAccount(e.target.value)}>{w.data.accounts.map((a) => <option key={a.id} value={a.id}>{tr(a.name, lang)}</option>)}</select>
              </Field>
              <Field label={t("category")}>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>{w.data.categories.filter((x) => x.kind === "expense").map((x) => <option key={x.id} value={x.id}>{tr(x.name, lang)}</option>)}</select>
              </Field>
            </div>
          </>
        )}
        <button className="primary full">{t("markPaid")}</button>
      </form>
    </Sheet>
  );
}

/* ======================= Recurring transaction ======================= */
export function RecurringSheet({ c, state, onClose }: { c: Ctx; state: { item?: Recurring } | null; onClose: () => void }) {
  const { w, t, lang } = c;
  const { toast } = useUi();
  const [f, setF] = useState({ title: "", amount: "", kind: "expense" as Kind, account_id: "", category_id: "", cadence: "monthly" as Cadence, next_run: today() });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!state) return;
    setError("");
    const r = state.item;
    setF(r ? { title: r.title, amount: String(r.amount), kind: r.kind, account_id: r.account_id || "", category_id: r.category_id || "", cadence: r.cadence, next_run: r.next_run }
      : { title: "", amount: "", kind: "expense", account_id: w.data.accounts[0]?.id || "", category_id: "", cadence: "monthly", next_run: today() });
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(e: FormEvent) {
    e.preventDefault();
    const amount = parseMoney(f.amount);
    if (!f.title.trim() || !f.account_id || !f.category_id) return setError(t("completeForm"));
    if (amount <= 0) return setError(t("invalidAmount"));
    const ok = await w.save("recurring_transactions", { title: f.title.trim(), amount, kind: f.kind, account_id: f.account_id, category_id: f.category_id, cadence: f.cadence, next_run: f.next_run, ...(state?.item ? {} : { is_active: true }) }, state?.item?.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  const cads: Cadence[] = ["weekly", "monthly", "yearly"];
  return (
    <Sheet open={!!state} onClose={onClose} title={state?.item ? t("editRecurring") : t("addRecurring")} closeLabel={t("close")}>
      <form onSubmit={submit} noValidate>
        <div className="kind-switch">
          {(["expense", "income"] as Kind[]).map((k) => <button type="button" key={k} className={f.kind === k ? "chosen" : ""} onClick={() => setF({ ...f, kind: k, category_id: "" })}>{t(k)}</button>)}
        </div>
        <Field label={t("txTitle")}><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t("txTitlePh")} required maxLength={80} /></Field>
        <Field label={t("amount")}><MoneyInput value={f.amount} onChange={(v) => setF({ ...f, amount: v })} /></Field>
        <div className="form-two">
          <Field label={t("account")}>
            <select value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}>
              <option value="">{t("chooseAccount")}</option>
              {w.data.accounts.map((a) => <option key={a.id} value={a.id}>{tr(a.name, lang)}</option>)}
            </select>
          </Field>
          <Field label={t("category")}>
            <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
              <option value="">{t("chooseCategory")}</option>
              {w.data.categories.filter((x) => x.kind === f.kind).map((x) => <option key={x.id} value={x.id}>{tr(x.name, lang)}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t("repeat")}>
          <div className="seg">{cads.map((r) => <button type="button" key={r} className={f.cadence === r ? "chosen" : ""} onClick={() => setF({ ...f, cadence: r })}>{t(`rec_${r}`)}</button>)}</div>
        </Field>
        <Field label={t("nextRun")} hint={t("recurringHint")}><input type="date" value={f.next_run} onChange={(e) => setF({ ...f, next_run: e.target.value })} required /></Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}

/* ======================= Category ======================= */
export function CategorySheet({ c, state, onClose }: { c: Ctx; state: { category?: Category; kind?: Kind } | null; onClose: () => void }) {
  const { w, t, lang } = c;
  const { toast } = useUi();
  const [f, setF] = useState({ name: "", kind: "expense" as Kind, icon: "circle" });
  useEffect(() => {
    if (!state) return;
    const x = state.category;
    setF(x ? { name: tr(x.name, lang), kind: x.kind, icon: x.icon } : { name: "", kind: state.kind || "expense", icon: "circle" });
  }, [state, lang]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    // keep the stored (Indonesian) name when the user didn't change the translated label
    const original = state?.category;
    const name = original && tr(original.name, lang) === f.name.trim() ? original.name : f.name.trim();
    const ok = await w.save("categories", { name, kind: f.kind, icon: f.icon }, original?.id);
    if (ok) { toast(t("saved")); onClose(); }
  }
  return (
    <Sheet open={!!state} onClose={onClose} title={state?.category ? t("editCategory") : t("addCategory")} closeLabel={t("close")}>
      <form onSubmit={submit}>
        <div className="kind-switch">
          {(["expense", "income"] as Kind[]).map((k) => <button type="button" key={k} className={f.kind === k ? "chosen" : ""} onClick={() => setF({ ...f, kind: k })}>{t(k)}</button>)}
        </div>
        <Field label={t("name")}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("categoryNamePh")} required maxLength={40} autoFocus /></Field>
        <Field label={t("icon")}>
          <div className="icon-grid">
            {Object.entries(ICONS).map(([key, I]) => (
              <button type="button" key={key} aria-label={key} className={`icon-pick ${f.icon === key ? "chosen" : ""}`} onClick={() => setF({ ...f, icon: key })}><I size={18} /></button>
            ))}
          </div>
        </Field>
        <button className="primary full">{t("save")}</button>
      </form>
    </Sheet>
  );
}
