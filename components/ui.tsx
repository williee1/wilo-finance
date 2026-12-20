"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  X, ChevronLeft, ChevronRight, CalendarDays, Wallet, Gift, Laptop, Utensils, Car, House, ShoppingBag, Heart, Clapperboard, Receipt, Circle,
  Coffee, Plane, GraduationCap, Baby, PawPrint, Shirt, Smartphone, Dumbbell, Fuel, Bus, Zap, Wifi, PiggyBank, TrendingUp, Briefcase, Sparkles,
  type LucideIcon,
} from "lucide-react";
import { fmtMonth, formatMoneyInput, shiftMonth, thisMonth } from "@/lib/format";
import type { Lang } from "@/lib/types";
import type { T } from "@/lib/i18n";

/* ---------------- Icons for categories ---------------- */
export const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet, gift: Gift, laptop: Laptop, briefcase: Briefcase, "trending-up": TrendingUp, "piggy-bank": PiggyBank,
  utensils: Utensils, coffee: Coffee, car: Car, fuel: Fuel, bus: Bus, house: House, zap: Zap, wifi: Wifi, receipt: Receipt,
  "shopping-bag": ShoppingBag, shirt: Shirt, smartphone: Smartphone, heart: Heart, dumbbell: Dumbbell, clapperboard: Clapperboard,
  plane: Plane, "graduation-cap": GraduationCap, baby: Baby, "paw-print": PawPrint, sparkles: Sparkles, circle: Circle,
};
export function CatIcon({ name, size = 18 }: { name?: string; size?: number }) {
  const I = (name && ICONS[name]) || Circle;
  return <I size={size} aria-hidden />;
}

/* ---------------- Sheet: centred modal on desktop, bottom sheet on phones ---------------- */
export function Sheet({ open, onClose, eyebrow, title, children, closeLabel }: {
  open: boolean; onClose: () => void; eyebrow?: string; title: string; children: ReactNode; closeLabel: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-grip" aria-hidden />
        <div className="modal-head">
          <div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={closeLabel}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- Money input with thousand separators ---------------- */
export function MoneyInput({ value, onChange, placeholder = "0", autoFocus, id }: {
  value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; id?: string;
}) {
  return (
    <div className="money-input">
      <span>Rp</span>
      <input id={id} inputMode="numeric" autoComplete="off" value={formatMoneyInput(value)} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ""))} />
    </div>
  );
}

export function QuickAmounts({ onPick, lang = "id" }: { onPick: (n: number) => void; lang?: Lang }) {
  const opts = [10000, 25000, 50000, 100000, 500000];
  return (
    <div className="chips">
      {opts.map((n) => <button type="button" key={n} className="chip" onClick={() => onPick(n)}>+{n >= 1000000 ? n / 1000000 + (lang === "id" ? "jt" : "M") : n / 1000 + (lang === "id" ? "rb" : "k")}</button>)}
    </div>
  );
}

/* ---------------- Month switcher ---------------- */
export function MonthSwitcher({ month, setMonth, lang, t, compact = false }: { month: string; setMonth: (m: string) => void; lang: Lang; t: T; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={`month-switch ${compact ? "compact" : ""}`}>
      <button type="button" aria-label={t("prevMonth")} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
      <button type="button" className="month-label" onClick={() => { try { ref.current?.showPicker(); } catch { ref.current?.focus(); } }}>
        <CalendarDays size={14} aria-hidden /> <span>{fmtMonth(month, lang, compact)}</span>
      </button>
      <input ref={ref} type="month" className="sr-only" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} tabIndex={-1} aria-hidden />
      <button type="button" aria-label={t("nextMonth")} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
      {month !== thisMonth() && !compact && <button type="button" className="month-today" onClick={() => setMonth(thisMonth())}>{t("thisMonth")}</button>}
    </div>
  );
}

/* ---------------- Progress bar ---------------- */
export function Progress({ value, tone }: { value: number; tone?: "warn" | "danger" | "ok" }) {
  return <div className={`goal-track ${tone || ""}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

export function Empty({ children, mascot = false }: { children: ReactNode; mascot?: boolean }) {
  return <div className={`empty ${mascot ? "with-mascot" : ""}`}>{mascot && <img src="/wilo-mascot.webp" alt="" width={84} height={84} />}<p>{children}</p></div>;
}

/* ---------------- Confirm dialog + toasts (context) ---------------- */
type ConfirmOpts = { message: string; confirmLabel?: string; danger?: boolean };
type UiCtx = { confirm: (o: ConfirmOpts) => Promise<boolean>; toast: (msg: string, kind?: "ok" | "error") => void };
const Ctx = createContext<UiCtx>({ confirm: async () => false, toast: () => undefined });
export const useUi = () => useContext(Ctx);

export function UiProvider({ children, t }: { children: ReactNode; t: T }) {
  const [dialog, setDialog] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: "ok" | "error" }[]>([]);
  const api: UiCtx = {
    confirm: (o) => new Promise((resolve) => setDialog({ ...o, resolve })),
    toast: (msg, kind = "ok") => {
      const id = Date.now() + Math.random();
      setToasts((v) => [...v.slice(-2), { id, msg, kind }]);
      setTimeout(() => setToasts((v) => v.filter((x) => x.id !== id)), kind === "error" ? 6000 : 2800);
    },
  };
  const close = (v: boolean) => { dialog?.resolve(v); setDialog(null); };
  return (
    <Ctx.Provider value={api}>
      {children}
      {dialog && (
        <div className="modal-backdrop confirm" onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}>
          <div className="modal small" role="alertdialog" aria-modal="true">
            <p className="confirm-text">{dialog.message}</p>
            <div className="confirm-actions">
              <button type="button" className="ghost" onClick={() => close(false)}>{t("cancel")}</button>
              <button type="button" className={`primary ${dialog.danger ? "danger" : ""}`} autoFocus onClick={() => close(true)}>{dialog.confirmLabel || t("confirm")}</button>
            </div>
          </div>
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((x) => <div key={x.id} className={`toast ${x.kind}`}>{x.msg}</div>)}
      </div>
    </Ctx.Provider>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small className="hint">{hint}</small>}</label>;
}
