"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "./supabase";
import type { DataState, Lang, Profile, TableName, Tables } from "./types";
import { addCadence, shiftMonth, thisMonth, toTimestamp, today, uid, ymd } from "./format";

const TABLES: TableName[] = ["accounts", "categories", "transactions", "transfers", "savings_goals", "budgets", "bills", "recurring_transactions"];
const ORDER: Record<TableName, [string, boolean]> = {
  accounts: ["created_at", true],
  categories: ["name", true],
  transactions: ["occurred_at", false],
  transfers: ["occurred_at", false],
  savings_goals: ["created_at", true],
  budgets: ["created_at", true],
  bills: ["due_date", true],
  recurring_transactions: ["next_run", true],
};
const DEMO_KEY = "wilo-demo-v2";
const DEMO_FLAG = "wilo-demo-active";
const LANG_KEY = "wilo-lang";

export const emptyData = (): DataState => ({
  accounts: [], categories: [], transactions: [], transfers: [], savings_goals: [], budgets: [], bills: [], recurring_transactions: [],
});

/* ---------------- Demo seed (relative to today, so it always looks fresh) ---------------- */
export function demoSeed(): DataState {
  const now = new Date();
  const m0 = thisMonth();
  const dayIn = (month: string, day: number) => {
    const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
    return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
  };
  const past = (d: string) => (d <= today() ? d : today());
  const cats = [
    ["c-gaji", "Gaji", "income", "wallet"], ["c-bonus", "Bonus", "income", "gift"], ["c-free", "Freelance", "income", "laptop"],
    ["c-food", "Makanan & Minuman", "expense", "utensils"], ["c-trans", "Transportasi", "expense", "car"],
    ["c-home", "Tempat Tinggal", "expense", "house"], ["c-shop", "Belanja", "expense", "shopping-bag"],
    ["c-health", "Kesehatan", "expense", "heart"], ["c-fun", "Hiburan", "expense", "clapperboard"],
    ["c-bills", "Tagihan", "expense", "receipt"], ["c-other", "Lainnya", "expense", "circle"],
  ] as const;
  const categories = cats.map(([id, name, kind, icon]) => ({ id, name, kind, icon }));
  const accounts = [
    { id: "a-cash", name: "Cash", account_type: "cash" as const, opening_balance: 1500000, currency: "IDR" },
    { id: "a-bca", name: "Bank BCA", account_type: "bank" as const, opening_balance: 4500000, currency: "IDR" },
    { id: "a-gopay", name: "GoPay", account_type: "e_wallet" as const, opening_balance: 150000, currency: "IDR" },
  ];
  const transactions: Tables["transactions"][] = [];
  const tx = (title: string, amount: number, kind: "income" | "expense", date: string, account_id: string, category_id: string) =>
    transactions.push({ id: uid(), title, amount, kind, occurred_at: toTimestamp(past(date)), note: null, account_id, category_id });
  for (let back = 2; back >= 0; back--) {
    const m = shiftMonth(m0, -back);
    const isNow = back === 0;
    tx("Gaji bulanan", 5500000, "income", dayIn(m, 1), "a-bca", "c-gaji");
    if (back === 1) tx("Freelance", 1200000, "income", dayIn(m, 18), "a-bca", "c-free");
    tx("Kos", 1500000, "expense", dayIn(m, 2), "a-bca", "c-home");
    tx("Belanja kebutuhan", 275000 + back * 40000, "expense", dayIn(m, 5), "a-cash", "c-shop");
    tx("Makan siang", 45000, "expense", dayIn(m, 6), "a-gopay", "c-food");
    tx("Kopi pagi", 28000, "expense", dayIn(m, 9), "a-gopay", "c-food");
    tx("Bensin", 60000, "expense", dayIn(m, 11), "a-cash", "c-trans");
    if (!isNow || now.getDate() >= 14) tx("Makan malam bareng teman", 180000, "expense", dayIn(m, 14), "a-bca", "c-food");
    if (!isNow || now.getDate() >= 20) tx("Nonton bioskop", 100000 - back * 10000, "expense", dayIn(m, 20), "a-gopay", "c-fun");
    if (!isNow) tx("Listrik", 350000, "expense", dayIn(m, 22), "a-bca", "c-bills");
  }
  const transfers = [2, 1, 0].map((back) => ({ id: uid(), from_account_id: "a-bca", to_account_id: "a-gopay", amount: 200000, occurred_at: toTimestamp(past(dayIn(shiftMonth(m0, -back), 1))), note: "Isi saldo GoPay" }));
  const in7 = new Date(); in7.setDate(in7.getDate() + 3);
  const in12 = new Date(); in12.setDate(in12.getDate() + 12);
  const nextMonth1 = dayIn(shiftMonth(m0, 1), 1);
  return {
    accounts, categories, transactions, transfers,
    savings_goals: [
      { id: "g-1", name: "Dana darurat", target_amount: 10000000, current_amount: 3500000, target_date: `${now.getFullYear() + 1}-06-30` },
      { id: "g-2", name: "Liburan", target_amount: 5000000, current_amount: 1750000, target_date: `${now.getFullYear() + 1}-03-01` },
    ],
    budgets: [
      { id: "b-1", category_id: "c-food", name: "Makan bulanan", amount_limit: 1200000, period_month: m0 + "-01" },
      { id: "b-2", category_id: "c-trans", name: "Transport bulanan", amount_limit: 400000, period_month: m0 + "-01" },
      { id: "b-3", category_id: "c-fun", name: "Hiburan", amount_limit: 150000, period_month: m0 + "-01" },
    ],
    bills: [
      { id: "bl-1", name: "Listrik", amount: 350000, due_date: ymd(in7), is_paid: false, recurrence: "monthly" },
      { id: "bl-2", name: "Internet rumah", amount: 330000, due_date: ymd(in12), is_paid: false, recurrence: "monthly" },
    ],
    recurring_transactions: [
      { id: "r-1", account_id: "a-bca", category_id: "c-gaji", title: "Gaji bulanan", amount: 5500000, kind: "income", cadence: "monthly", next_run: nextMonth1, is_active: true },
      { id: "r-2", account_id: "a-gopay", category_id: "c-fun", title: "Langganan musik", amount: 55000, kind: "expense", cadence: "monthly", next_run: dayIn(shiftMonth(m0, 1), 15), is_active: true },
    ],
  };
}

const safeGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

type Notify = (msg: string, kind?: "ok" | "error") => void;

export function useWilo(notify: Notify, onAutoRecorded: (n: number) => void) {
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(false);
  const [booted, setBooted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [data, setData] = useState<DataState>(emptyData);
  const [lang, setLangState] = useState<Lang>("id");
  const [loadError, setLoadError] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [payInfo, setPayInfo] = useState("");
  const [midtrans, setMidtrans] = useState(false);
  const recurringRan = useRef(false);
  const demoRef = useRef(false);
  demoRef.current = demo;

  /* ---------- boot: language, demo, session ---------- */
  useEffect(() => {
    const savedLang = safeGet(LANG_KEY);
    if (savedLang === "id" || savedLang === "en") setLangState(savedLang);
    else if (typeof navigator !== "undefined" && !navigator.language.toLowerCase().startsWith("id")) setLangState("en");

    if (safeGet(DEMO_FLAG) === "1") {
      let stored: DataState | null = null;
      try { stored = JSON.parse(safeGet(DEMO_KEY) || "null"); } catch { stored = null; }
      if (!stored?.accounts?.length) stored = null;
      setData({ ...emptyData(), ...(stored || demoSeed()) });
      setProfile({ id: "demo", display_name: null, currency: "IDR" });
      setDemo(true);
      setDataReady(true);
    }
    supabase.auth.getSession().then(({ data: d }) => { setSession(d.session); setBooted(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(next);
    });
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => { if (typeof document !== "undefined") document.documentElement.lang = lang; }, [lang]);

  /* ---------- persist demo ---------- */
  useEffect(() => { if (demo) safeSet(DEMO_KEY, JSON.stringify(data)); }, [demo, data]);

  /* ---------- load from Supabase ---------- */
  const fetchAll = useCallback(async (table: TableName) => {
    const [col, asc] = ORDER[table];
    const rows: unknown[] = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data: chunk, error } = await supabase.from(table).select("*").order(col, { ascending: asc }).range(from, from + 999);
      if (error) throw error;
      rows.push(...(chunk || []));
      if (!chunk || chunk.length < 1000) break;
    }
    return rows.map((r) => normalize(table, r as Record<string, unknown>));
  }, [supabase]);

  const loadTables = useCallback(async (tables: TableName[] = TABLES) => {
    if (!session?.user) return;
    const results = await Promise.allSettled(tables.map((t) => fetchAll(t)));
    let failed = false;
    setData((prev) => {
      const next = { ...prev } as DataState;
      results.forEach((r, i) => {
        if (r.status === "fulfilled") (next as Record<string, unknown>)[tables[i]] = r.value;
        else failed = true;
      });
      return next;
    });
    setLoadError(failed);
  }, [fetchAll, session?.user]);

  const reload = useCallback(async () => {
    if (demoRef.current || !session?.user) return;
    setLoading(true);
    const { data: p } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    if (p) {
      setProfile(p as Profile);
      if (!safeGet(LANG_KEY) && (p.language === "id" || p.language === "en")) setLangState(p.language);
    }
    await loadTables();
    setLoading(false);
    setDataReady(true);
    loadBilling();
  }, [loadTables, session?.user, supabase]);

  useEffect(() => {
    if (!booted) return; // wait until the saved session/demo state is known, or a refresh would wipe the demo
    if (session?.user && !demo) { reload(); }
    if (!session && !demo) { setProfile(null); setData(emptyData()); recurringRan.current = false; setDataReady(false); setIsAdmin(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id, demo, booted]);

  /** Payment set-up (manual instructions, Midtrans on/off) and the admin flag */
  const loadBilling = useCallback(async () => {
    const [info, admin, cfg] = await Promise.allSettled([
      supabase.rpc("get_payment_info"),
      supabase.rpc("is_admin"),
      fetch("/api/config").then((r) => r.json()),
    ]);
    if (info.status === "fulfilled" && typeof info.value.data === "string") setPayInfo(info.value.data);
    if (admin.status === "fulfilled") setIsAdmin(admin.value.data === true);
    if (cfg.status === "fulfilled") setMidtrans(!!cfg.value?.midtrans);
  }, [supabase]);

  /* ---------- generic CRUD ---------- */
  const save = useCallback(async <K extends TableName>(table: K, values: Partial<Tables[K]>, id?: string): Promise<boolean> => {
    if (demoRef.current) {
      setData((prev) => {
        const list = prev[table] as Tables[K][];
        const next = id
          ? list.map((row) => ((row as { id: string }).id === id ? { ...row, ...values } : row))
          : [{ id: uid(), created_at: new Date().toISOString(), ...values } as Tables[K], ...list];
        return { ...prev, [table]: next };
      });
      return true;
    }
    if (!session?.user) return false;
    const res = id
      ? await supabase.from(table).update(values as never).eq("id", id)
      : await supabase.from(table).insert({ ...values, user_id: session.user.id } as never);
    if (res.error) { notify(res.error.message, "error"); return false; }
    await loadTables([table]);
    return true;
  }, [loadTables, notify, session?.user, supabase]);

  const remove = useCallback(async (table: TableName, id: string): Promise<boolean> => {
    if (demoRef.current) {
      setData((prev) => ({ ...prev, [table]: (prev[table] as { id: string }[]).filter((r) => r.id !== id) }));
      return true;
    }
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) { notify(error.message, "error"); return false; }
    await loadTables([table]);
    return true;
  }, [loadTables, notify, supabase]);

  /* ---------- recurring transactions: record what's due ---------- */
  useEffect(() => {
    if (!dataReady || recurringRan.current) return;
    const due = data.recurring_transactions.filter((r) => r.is_active && r.next_run <= today() && r.account_id && r.category_id);
    recurringRan.current = true;
    if (!due.length) return;
    (async () => {
      let count = 0;
      for (const r of due) {
        let next = r.next_run;
        let guard = 0;
        while (next <= today() && guard < 36) {
          const ok = await save("transactions", { title: r.title, amount: r.amount, kind: r.kind, account_id: r.account_id!, category_id: r.category_id!, occurred_at: toTimestamp(next), note: null });
          if (!ok) break;
          count++; guard++;
          next = addCadence(next, r.cadence);
        }
        await save("recurring_transactions", { next_run: next }, r.id);
      }
      if (count) onAutoRecorded(count);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataReady]);

  /* ---------- profile, language, demo controls ---------- */
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    safeSet(LANG_KEY, l);
    if (!demoRef.current && session?.user) supabase.from("profiles").update({ language: l }).eq("id", session.user.id).then(() => undefined);
  }, [session?.user, supabase]);

  const updateProfile = useCallback(async (patch: Partial<Profile>) => {
    setProfile((p) => (p ? { ...p, ...patch } : p));
    if (demoRef.current || !session?.user) return true;
    const { error } = await supabase.from("profiles").update(patch).eq("id", session.user.id);
    if (error) { notify(error.message, "error"); return false; }
    return true;
  }, [notify, session?.user, supabase]);

  const startDemo = useCallback(() => {
    let stored: DataState | null = null;
    try { stored = JSON.parse(safeGet(DEMO_KEY) || "null"); } catch { stored = null; }
    if (!stored?.accounts?.length) stored = null;
    setData({ ...emptyData(), ...(stored || demoSeed()) });
    setProfile({ id: "demo", display_name: null, currency: "IDR" });
    recurringRan.current = false;
    safeSet(DEMO_FLAG, "1");
    setDemo(true);
    setDataReady(true);
  }, []);
  const exitDemo = useCallback(() => {
    safeSet(DEMO_FLAG, null);
    setDemo(false);
    setDataReady(false);
    recurringRan.current = false;
    setData(emptyData());
    setProfile(null);
  }, []);
  const resetDemo = useCallback(() => {
    const seed = demoSeed();
    setData(seed);
    safeSet(DEMO_KEY, JSON.stringify(seed));
  }, []);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); }, [supabase]);

  /** Re-read the profile (after a payment). Resolves true when Premium is paid and active. */
  const refreshProfile = useCallback(async () => {
    if (demoRef.current || !session?.user) return false;
    const { data: p } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    if (p) setProfile(p as Profile);
    return !!(p?.premium_until && new Date(p.premium_until) > new Date());
  }, [session?.user, supabase]);

  return {
    supabase, session, demo, booted, loading, recovery, setRecovery, loadError,
    profile, data, lang, setLang, updateProfile, refreshProfile,
    isAdmin, payInfo, setPayInfo, midtrans, payReady: midtrans || payInfo.trim().length > 0, loadBilling,
    save, remove, reload, startDemo, exitDemo, resetDemo, signOut,
  };
}

function normalize(table: TableName, r: Record<string, unknown>) {
  const num = (k: string) => { if (k in r) r[k] = Number(r[k]) || 0; };
  ["opening_balance", "amount", "target_amount", "current_amount", "amount_limit"].forEach(num);
  if (table === "budgets" && typeof r.period_month === "string") r.period_month = r.period_month.slice(0, 10);
  return r;
}

export type Wilo = ReturnType<typeof useWilo>;
