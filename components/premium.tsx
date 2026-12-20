"use client";

import { useEffect, useState } from "react";
import { Check, Lock, Sparkles, ShieldCheck } from "lucide-react";
import type { Ctx } from "./forms";
import { Sheet, useUi } from "./ui";
import { PREMIUM_PRICE, type Plan } from "@/lib/premium";
import { fmtDate, idr } from "@/lib/format";

type SnapWindow = Window & { snap?: { pay: (token: string, opts: Record<string, (r?: unknown) => void>) => void } };

function loadSnap(isProduction: boolean, clientKey: string): Promise<void> {
  const src = `https://app${isProduction ? "" : ".sandbox"}.midtrans.com/snap/snap.js`;
  const w = window as SnapWindow;
  const existing = document.querySelector<HTMLScriptElement>(`script[data-wilo-snap]`);
  if (existing && existing.src === src && w.snap) return Promise.resolve();
  existing?.remove();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.setAttribute("data-client-key", clientKey);
    s.setAttribute("data-wilo-snap", "1");
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("snap"));
    document.body.appendChild(s);
  });
}

export function PremiumSheet({ c, open, onClose }: { c: Ctx; open: boolean; onClose: () => void }) {
  const { w, t, plan } = c;
  const { toast } = useUi();
  const [months, setMonths] = useState(1);
  const [busy, setBusy] = useState(false);
  const [sender, setSender] = useState("");
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!open || w.demo || !w.session) return;
    w.supabase.from("payments").select("id").eq("status", "pending").eq("provider", "manual").limit(1)
      .then(({ data }) => setWaiting(!!data?.length));
  }, [open, w.demo, w.session, w.supabase]);

  async function manualPaid() {
    setBusy(true);
    const { data, error } = await w.supabase.rpc("request_manual_payment", { p_months: months, p_note: sender.trim() });
    setBusy(false);
    if (error) return toast(t("payError"), "error");
    if (data === "too_many_pending") return toast(t("tooManyPending"), "error");
    toast(t("manualSent"));
    setWaiting(true);
    setSender("");
    onClose();
  }

  async function pollActivation() {
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      const ok = await w.refreshProfile();
      if (ok) { toast(t("paySuccess")); return; }
    }
    toast(t("payWaiting"));
  }

  async function subscribe() {
    if (w.demo || !w.session) return;
    setBusy(true);
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${w.session.access_token}` },
        body: JSON.stringify({ months }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 503) { toast(t("payNotReady"), "error"); setBusy(false); return; }
      if (!res.ok || !data.token) { toast(t("payError"), "error"); setBusy(false); return; }
      await loadSnap(!!data.is_production, data.client_key);
      const snap = (window as SnapWindow).snap;
      if (!snap) { window.location.href = data.redirect_url; return; }
      onClose();
      snap.pay(data.token, {
        onSuccess: () => { void pollActivation(); },
        onPending: () => { toast(t("payPending")); void pollActivation(); },
        onError: () => toast(t("payError"), "error"),
        onClose: () => toast(t("payClosed")),
      });
    } catch {
      toast(t("payError"), "error");
    }
    setBusy(false);
  }

  const price = idr(PREMIUM_PRICE);
  const feats = [t("feat_smart"), t("feat_autocat"), t("feat_reports")];
  return (
    <Sheet open={open} onClose={onClose} eyebrow={t("premium").toUpperCase()} title={t("premiumTitle")} closeLabel={t("close")}>
      <div className="premium-hero">
        <Sparkles size={22} aria-hidden />
        <div><b>{price}<small>{t("perMonth")}</small></b><p>{t("premiumPitch")}</p></div>
      </div>
      <ul className="feat-list">{feats.map((f) => <li key={f}><Check size={16} aria-hidden /> {f}</li>)}</ul>
      <PlanLine c={c} plan={plan} />
      {w.demo ? (
        <>
          <p className="form-msg ok">{t("demoNeedsAccount")}</p>
          <button className="primary full big" onClick={() => { onClose(); w.exitDemo(); }}>{t("signupLink")}</button>
        </>
      ) : !w.payReady ? (
        <p className="form-msg ok">{t("comingSoon")}</p>
      ) : (
        <>
          <div className="seg big">
            {[1, 3, 12].map((m) => (
              <button type="button" key={m} className={months === m ? "chosen" : ""} onClick={() => setMonths(m)}>
                {t("months", { n: m })} · {idr(PREMIUM_PRICE * m)}
              </button>
            ))}
          </div>
          {waiting && <p className="form-msg ok">{t("waitingReview")}</p>}
          {w.midtrans ? (
            <>
              <button className="primary full big" disabled={busy} onClick={subscribe} style={{ marginTop: 12 }}>
                {t("subscribe", { price: idr(PREMIUM_PRICE * months) })}
              </button>
              <p className="hint"><ShieldCheck size={14} aria-hidden /> {t("securePay")}</p>
            </>
          ) : (
            <>
              <h3 className="sheet-sub">{t("manualSteps")}</h3>
              <div className="pay-info">{w.payInfo}</div>
              <p className="hint">{t("manualStep2")}</p>
              <label className="field"><span>{t("senderName")}</span>
                <input value={sender} onChange={(e) => setSender(e.target.value)} placeholder={t("senderPh")} maxLength={120} />
              </label>
              <button className="primary full big" disabled={busy} onClick={manualPaid}>{t("iPaid", { price: idr(PREMIUM_PRICE * months) })}</button>
            </>
          )}
          {plan.status === "trial" && <p className="hint">{t("upgradeAnytime")}</p>}
        </>
      )}
    </Sheet>
  );
}

export function PlanLine({ c, plan }: { c: Ctx; plan: Plan }) {
  const { t, lang } = c;
  const text = plan.status === "demo" ? t("demoPremium")
    : plan.status === "trial" ? t("trialLeft", { n: plan.daysLeft })
    : plan.status === "active" ? t("activeUntil", { date: fmtDate(plan.until!.toISOString(), lang) })
    : t("expiredBanner", { price: idr(PREMIUM_PRICE) });
  return <p className={`plan-line ${plan.premium ? "on" : "off"}`}><Sparkles size={14} aria-hidden /> {text}</p>;
}

export function PlanBanner({ c, onUpgrade }: { c: Ctx; onUpgrade: () => void }) {
  const { t, plan } = c;
  if (plan.status === "demo" || plan.status === "active") return null;
  if (plan.status === "trial" && plan.daysLeft > 3) return null;
  return (
    <div className={`notice premium-notice ${plan.premium ? "" : "off"}`}>
      <PlanLine c={c} plan={plan} />
      {c.w.payReady && <button className="primary small" onClick={onUpgrade}><Sparkles size={14} /> {t("upgrade")}</button>}
    </div>
  );
}

export function Locked({ c, feature, onUpgrade, compact = false }: { c: Ctx; feature: string; onUpgrade: () => void; compact?: boolean }) {
  const { t } = c;
  return (
    <div className={`locked ${compact ? "compact" : "panel page-panel"}`}>
      <span className="lock-icon"><Lock size={compact ? 16 : 22} aria-hidden /></span>
      <h3>{t("lockedTitle")}</h3>
      <p>{t("lockedText", { feature, price: idr(PREMIUM_PRICE) })}</p>
      {c.w.payReady || c.w.demo ? <button className="primary" onClick={onUpgrade}><Sparkles size={15} /> {t("upgrade")}</button> : <p className="hint strong">{t("comingSoon")}</p>}
    </div>
  );
}
