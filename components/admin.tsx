"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import type { Ctx } from "./forms";
import { Empty, Field, useUi } from "./ui";
import { fmtDate, idr } from "@/lib/format";

type Row = { id: string; order_id: string; email: string; amount: number; months: number; status: string; provider: string; note: string | null; created_at: string; premium_until: string | null };

export function Admin({ c }: { c: Ctx }) {
  const { w, t, lang } = c;
  const { toast, confirm } = useUi();
  const [info, setInfo] = useState(w.payInfo);
  const [pending, setPending] = useState<Row[]>([]);
  const [history, setHistory] = useState<Row[]>([]);
  const [email, setEmail] = useState("");
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, h] = await Promise.all([
      w.supabase.rpc("admin_list_payments", { p_status: "pending" }),
      w.supabase.rpc("admin_list_payments", { p_status: "all" }),
    ]);
    if (p.error) { toast(p.error.message, "error"); return; }
    setPending((p.data as Row[]) || []);
    setHistory(((h.data as Row[]) || []).filter((r) => r.status !== "pending").slice(0, 50));
  }, [w.supabase, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setInfo(w.payInfo); }, [w.payInfo]);

  async function saveInfo(e: FormEvent) {
    e.preventDefault();
    const { error } = await w.supabase.rpc("admin_set_payment_info", { p_text: info });
    if (error) return toast(error.message, "error");
    w.setPayInfo(info);
    toast(t("saved"));
  }
  async function review(r: Row, approve: boolean) {
    if (!approve && !(await confirm({ message: `${t("reject")} ${r.email} · ${idr(r.amount)}?`, confirmLabel: t("reject"), danger: true }))) return;
    const { error } = await w.supabase.rpc("admin_review_payment", { p_id: r.id, p_approve: approve });
    if (error) return toast(error.message, "error");
    toast(approve ? t("saved") : t("deleted"));
    load();
  }
  async function grant(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    const { data, error } = await w.supabase.rpc("admin_grant_premium", { p_email: email.trim(), p_months: months });
    setBusy(false);
    if (error) return toast(error.message.includes("no_user") ? t("noUser") : error.message, "error");
    toast(t("granted", { date: fmtDate(String(data), lang) }));
    setEmail("");
    load();
  }

  const statusLabel = (s: string) => t(`st_${s}` as Parameters<typeof t>[0]);
  const rowLine = (r: Row) => `${idr(r.amount)} · ${t("months", { n: r.months })} · ${r.provider} · ${fmtDate(r.created_at, lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;

  return (
    <section className="settings-grid">
      <article className="panel">
        <div className="panel-head"><div><h2>{t("pendingTitle")}</h2><p>{pending.length}</p></div>
          <button className="icon-btn sm" aria-label={t("refresh")} onClick={load}><RefreshCw size={14} /></button></div>
        {pending.length ? pending.map((r) => (
          <div className="bill-row" key={r.id}>
            <div className="grow"><b>{r.email}</b><small>{rowLine(r)}{r.note ? ` · “${r.note}”` : ""}</small></div>
            <button className="primary small" onClick={() => review(r, true)}><Check size={14} /> {t("approve")}</button>
            <button className="icon-btn sm" aria-label={t("reject")} onClick={() => review(r, false)}><X size={14} /></button>
          </div>
        )) : <Empty>{t("noPending")}</Empty>}
      </article>

      <article className="panel">
        <div className="panel-head"><div><h2>{t("payInfoTitle")}</h2><p>{t("payInfoHint")}</p></div></div>
        <form onSubmit={saveInfo}>
          <label className="field"><span className="sr-only">{t("payInfoTitle")}</span>
            <textarea value={info} onChange={(e) => setInfo(e.target.value)} placeholder={t("payInfoPh")} rows={5} maxLength={2000} />
          </label>
          <button className="primary">{t("save")}</button>
        </form>
      </article>

      <article className="panel">
        <div className="panel-head"><div><h2>{t("grantTitle")}</h2><p>{t("grantHint")}</p></div></div>
        <form onSubmit={grant}>
          <Field label={t("userEmail")}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" required /></Field>
          <div className="seg">{[1, 3, 12].map((m) => <button type="button" key={m} className={months === m ? "chosen" : ""} onClick={() => setMonths(m)}>{t("months", { n: m })}</button>)}</div>
          <button className="primary" disabled={busy} style={{ marginTop: 12 }}>{t("grantBtn")}</button>
        </form>
      </article>

      <article className="panel">
        <div className="panel-head"><div><h2>{t("historyTitle")}</h2></div></div>
        {history.length ? history.map((r) => (
          <div className="bill-row" key={r.id}>
            <div className="grow"><b>{r.email}</b><small>{rowLine(r)}</small></div>
            <span className={`status ${r.status === "paid" ? "ok" : "danger"}`}>{statusLabel(r.status)}</span>
          </div>
        )) : <Empty>{t("noData")}</Empty>}
      </article>
    </section>
  );
}
