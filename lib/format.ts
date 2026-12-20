import type { Lang, Cadence } from "./types";

export const locale = (lang: Lang) => (lang === "id" ? "id-ID" : "en-US");

export const idr = (n: number) =>
  "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(Math.abs(Number(n) || 0)));

export const signedIdr = (n: number) => (n < 0 ? "− " : "") + idr(n);

/** Compact amounts for charts: 1,2 jt / 1.2M */
export const compact = (n: number, lang: Lang) =>
  new Intl.NumberFormat(locale(lang), { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** Local YYYY-MM-DD for a Date */
export const ymd = (d: Date) => {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const today = () => ymd(new Date());
export const thisMonth = () => today().slice(0, 7);

/** Local date key of a timestamp or date string */
export const dateKey = (iso: string) => (iso.length === 10 ? iso : ymd(new Date(iso)));
export const monthKey = (iso: string) => dateKey(iso).slice(0, 7);

/** Store a picked date at local noon so time zones never shift the day */
export const toTimestamp = (date: string) => new Date(date + "T12:00:00").toISOString();

export const parseDate = (s: string) => new Date((s.length === 10 ? s : dateKey(s)) + "T12:00:00");

export const fmtDate = (s: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  parseDate(s).toLocaleDateString(locale(lang), opts);

export const fmtMonth = (m: string, lang: Lang, short = false) =>
  new Date(m + "-01T12:00:00").toLocaleDateString(locale(lang), { month: short ? "short" : "long", year: "numeric" });

export const shiftMonth = (m: string, delta: number) => {
  const d = new Date(m + "-01T12:00:00");
  d.setMonth(d.getMonth() + delta);
  return ymd(d).slice(0, 7);
};

export const addCadence = (date: string, cadence: Cadence) => {
  const d = parseDate(date);
  const day = d.getDate();
  if (cadence === "weekly") d.setDate(d.getDate() + 7);
  if (cadence === "monthly") {
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  if (cadence === "yearly") d.setFullYear(d.getFullYear() + 1);
  return ymd(d);
};

export const daysBetween = (from: string, to: string) =>
  Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86400000);

export const monthsBetween = (from: string, to: string) => {
  const a = parseDate(from), b = parseDate(to);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() >= a.getDate() ? 0 : -1);
};

/** "1.500.000" -> 1500000 */
export const parseMoney = (s: string) => Number(String(s).replace(/[^\d]/g, "")) || 0;
export const formatMoneyInput = (s: string) => {
  const n = String(s).replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "");
  return n ? new Intl.NumberFormat("id-ID").format(Number(n)) : "";
};

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
