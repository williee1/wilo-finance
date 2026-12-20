"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { planOf } from "@/lib/premium";
import { PlanBanner, PremiumSheet, Locked } from "@/components/premium";
import { SmartBox } from "@/components/smart";
import { Admin } from "@/components/admin";
import { InstallButton, InstallSheet } from "@/components/install";
import {
  Activity, BarChart3, CalendarDays, CreditCard, LayoutDashboard, LogOut, Plus, Settings as SettingsIcon, Target, Tags, Wallet,
  Menu, RefreshCw, Globe, ArrowUpRight, ArrowDownLeft, ArrowLeftRight, X, Sparkles, ShieldCheck,
} from "lucide-react";
import { useWilo } from "@/lib/useWilo";
import { makeT, tr } from "@/lib/i18n";
import type { Page } from "@/lib/types";
import { thisMonth } from "@/lib/format";
import { Auth, RecoverySheet } from "@/components/Auth";
import { MonthSwitcher, Sheet, UiProvider, useUi } from "@/components/ui";
import {
  AccountSheet, BillSheet, BudgetSheet, CategorySheet, GoalSheet, PayBillSheet, RecurringSheet, SavingsSheet, TxSheet,
  type Ctx, type TxSheetState,
} from "@/components/forms";
import { Accounts, Bills, Budgets, Categories, Dashboard, Reports, Savings, Settings, Transactions, type Openers } from "@/components/views";
import type { Account, Bill, Budget, Category, Goal, Kind, Recurring } from "@/lib/types";

const NAV: { key: Page; icon: typeof Activity }[] = [
  { key: "dashboard", icon: LayoutDashboard },
  { key: "transactions", icon: Activity },
  { key: "budgets", icon: Wallet },
  { key: "savings", icon: Target },
  { key: "bills", icon: CalendarDays },
  { key: "reports", icon: BarChart3 },
  { key: "categories", icon: Tags },
  { key: "accounts", icon: CreditCard },
  { key: "settings", icon: SettingsIcon },
];
const MONTH_PAGES: Page[] = ["dashboard", "transactions", "budgets", "reports"];

export default function Home() {
  const toastRef = useRef<(m: string, k?: "ok" | "error") => void>(() => undefined);
  const notify = useCallback((m: string, k?: "ok" | "error") => toastRef.current(m, k), []);
  const autoRef = useRef<(n: number) => void>(() => undefined);
  const w = useWilo(notify, useCallback((n: number) => autoRef.current(n), []));
  const t = useMemo(() => makeT(w.lang), [w.lang]);

  return (
    <UiProvider t={t}>
      <ToastBridge onReady={(fn) => { toastRef.current = fn; autoRef.current = (n) => fn(t("autoRecorded", { n })); }} />
      {!w.booted ? <div className="splash"><img src="/wilo-mascot.webp" alt="" width={96} height={96} /><p>{t("loading")}</p></div>
        : !w.session && !w.demo ? <Auth w={w} t={t} lang={w.lang} />
        : <App w={w} t={t} />}
      {w.recovery && w.session && <RecoverySheet w={w} t={t} />}
    </UiProvider>
  );
}

function ToastBridge({ onReady }: { onReady: (fn: (m: string, k?: "ok" | "error") => void) => void }) {
  const { toast } = useUi();
  onReady(toast);
  return null;
}

const PREMIUM_PAGES: Page[] = ["reports"];

function App({ w, t }: { w: ReturnType<typeof useWilo>; t: ReturnType<typeof makeT> }) {
  const lang = w.lang;
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const plan = useMemo(() => planOf(w.profile, w.demo), [w.profile, w.demo]);
  const c: Ctx = { w, t, lang, plan, openPremium: () => setPremiumOpen(true) };
  const { toast } = useUi();
  // back from a Midtrans redirect page
  useEffect(() => {
    if (typeof window === "undefined" || !new URLSearchParams(window.location.search).has("payment")) return;
    window.history.replaceState(null, "", window.location.pathname);
    (async () => {
      for (let i = 0; i < 6; i++) { if (await w.refreshProfile()) { toast(t("paySuccess")); return; } await new Promise((r) => setTimeout(r, 2500)); }
    })();
  }, [w.session?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [page, setPage] = useState<Page>("dashboard");
  const [month, setMonth] = useState(thisMonth());
  const [drawer, setDrawer] = useState(false);
  const [quick, setQuick] = useState(false);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  const [txS, setTxS] = useState<TxSheetState>(null);
  const [accS, setAccS] = useState<{ account?: Account } | null>(null);
  const [goalS, setGoalS] = useState<{ goal?: Goal } | null>(null);
  const [savS, setSavS] = useState<Goal | null>(null);
  const [budS, setBudS] = useState<{ budget?: Budget } | null>(null);
  const [billS, setBillS] = useState<{ bill?: Bill } | null>(null);
  const [payS, setPayS] = useState<Bill | null>(null);
  const [recS, setRecS] = useState<{ item?: Recurring } | null>(null);
  const [catS, setCatS] = useState<{ category?: Category; kind?: Kind } | null>(null);

  const open: Openers = {
    tx: (s) => { setQuick(false); setTxS(s); }, account: setAccS, goal: setGoalS, savings: setSavS, budget: setBudS,
    bill: setBillS, pay: setPayS, recurring: setRecS, category: setCatS,
  };
  const go = (p: Page) => { setPage(p); setDrawer(false); window.scrollTo({ top: 0 }); };
  const name = w.profile?.display_name || (w.demo ? "" : w.session?.user?.email?.split("@")[0]) || t("friend");
  const showMonth = MONTH_PAGES.includes(page);
  const props = { c, month, open, go };

  const views: Record<Page, React.ReactNode> = {
    dashboard: <Dashboard {...props} />, transactions: <Transactions {...props} />, budgets: <Budgets {...props} />,
    savings: <Savings {...props} />, bills: <Bills {...props} />, reports: <Reports {...props} />,
    categories: <Categories {...props} />, accounts: <Accounts {...props} />, settings: <Settings key={w.profile?.display_name || ""} {...props} />,
    admin: w.isAdmin ? <Admin c={c} /> : <Dashboard {...props} />,
  };

  return (
    <main className="shell">
      {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)} />}
      <aside className={`sidebar ${drawer ? "open" : ""}`} aria-label={t("menu")}>
        <div className="brand side-brand">
          <img src="/wilo-mascot.webp" alt="WILO" width={50} height={50} />
          <div><b>WILO<span>✦</span></b><small>PERSONAL FINANCE</small></div>
          <button className="icon-btn drawer-close" onClick={() => setDrawer(false)} aria-label={t("close")}><X size={18} /></button>
        </div>
        <div className="nav-label">{t("menu").toUpperCase()}</div>
        <nav>
          {NAV.map(({ key, icon: Icon }) => (
            <button key={key} className={`nav-item ${page === key ? "active" : ""}`} aria-current={page === key ? "page" : undefined} onClick={() => go(key)}>
              <Icon size={18} aria-hidden />{t(key)}
              {PREMIUM_PAGES.includes(key) && !plan.premium && <span className="nav-lock">{t("premium")}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="mini-mascot"><img src="/wilo-mascot.webp" alt="" width={84} height={84} /><p>{t("sidebarQuote").split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}</p></div>
          {w.isAdmin && <button className={`nav-item ${page === "admin" ? "active" : ""}`} onClick={() => go("admin")}><ShieldCheck size={18} aria-hidden />{t("admin")}</button>}
          {(w.payReady || plan.status === "active" || plan.status === "demo") && <button className={`nav-item premium-nav ${plan.premium ? "" : "off"}`} onClick={() => { setDrawer(false); setPremiumOpen(true); }}><Sparkles size={18} aria-hidden /> {plan.status === "active" ? t("premium") : plan.status === "trial" ? t("trialLeft", { n: plan.daysLeft }) : plan.status === "demo" ? t("demoPremium") : t("upgrade") + " · " + t("premium")}</button>}
          <InstallButton className="nav-item" t={t} onIos={() => { setDrawer(false); setInstallOpen(true); }} />
          <button className="nav-item" onClick={() => w.setLang(lang === "id" ? "en" : "id")}><Globe size={18} aria-hidden /> {t("switchLang")}</button>
          {w.demo
            ? <button className="nav-item" onClick={w.exitDemo}><LogOut size={18} aria-hidden />{t("exitDemo")}</button>
            : <button className="nav-item" onClick={w.signOut}><LogOut size={18} aria-hidden />{t("signout")}</button>}
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setDrawer(true)} aria-label={t("openMenu")}><Menu size={19} /></button>
          <div className="title-block">
            <div className="eyebrow">WILO / {t(page).toUpperCase()}</div>
            <h1>{page === "dashboard" ? t("hello", { name: tr(name, lang) }) : t(page)}</h1>
            <p>{t(`sub_${page}` as Parameters<typeof t>[0])}</p>
          </div>
          <div className="top-actions">
            {showMonth && <div className="hide-mobile"><MonthSwitcher month={month} setMonth={setMonth} lang={lang} t={t} /></div>}
            {w.payReady && plan.status !== "active" && plan.status !== "demo" && <button className="upgrade-pill" aria-label={t("upgrade")} onClick={() => setPremiumOpen(true)}><Sparkles size={14} aria-hidden /> <span>{t("upgrade")}</span></button>}
            {!w.demo && <button className="icon-btn hide-mobile" aria-label={t("refresh")} title={t("refresh")} onClick={w.reload}><RefreshCw size={17} className={w.loading ? "spin" : ""} /></button>}
            <button className="avatar" aria-label={t("settings")} onClick={() => go("settings")}>{(tr(name, lang) || "W").slice(0, 1).toUpperCase()}</button>
          </div>
        </header>
        {showMonth && <div className="mobile-month"><MonthSwitcher month={month} setMonth={setMonth} lang={lang} t={t} /></div>}
        {w.demo && <div className="notice"><b>{t("demoBadge")}</b><span>{t("demoNote")}</span></div>}
        {w.loadError && <div className="notice error"><span>{t("errDataMissing")}</span><button className="text-btn" onClick={w.reload}>{t("refresh")}</button></div>}
        <PlanBanner c={c} onUpgrade={() => setPremiumOpen(true)} />
        {w.loading && !w.data.accounts.length ? <div className="loading">{t("loading")}</div>
          : PREMIUM_PAGES.includes(page) && !plan.premium ? <Locked c={c} feature={t(page)} onUpgrade={() => setPremiumOpen(true)} />
          : views[page]}
      </section>

      {/* phone bottom bar */}
      <nav className="bottom-nav" aria-label={t("menu")}>
        {(["dashboard", "transactions"] as Page[]).map((k) => { const I = NAV.find((n) => n.key === k)!.icon; return (
          <button key={k} className={page === k ? "active" : ""} onClick={() => go(k)}><I size={20} aria-hidden /><span>{t(k)}</span></button>
        ); })}
        <button className="fab" aria-label={t("quickAdd")} onClick={() => setQuick(true)}><Plus size={26} /></button>
        <button className={page === "budgets" ? "active" : ""} onClick={() => go("budgets")}><Wallet size={20} aria-hidden /><span>{t("budgets")}</span></button>
        <button className={!["dashboard", "transactions", "budgets"].includes(page) ? "active" : ""} onClick={() => setDrawer(true)}><Menu size={20} aria-hidden /><span>{t("more")}</span></button>
      </nav>

      <Sheet open={quick} onClose={() => setQuick(false)} title={t("quickAdd")} closeLabel={t("close")}>
        {quick && <SmartBox c={c} autoFocus onDraft={(d, text) => open.tx({ mode: d.mode, text })} onUpgrade={() => { setQuick(false); setPremiumOpen(true); }} />}
        <div className="quick-grid">
          <button onClick={() => open.tx({ mode: "expense" })}><span className="quick-icon"><ArrowUpRight size={20} /></span><b>{t("expense")}</b><small>{t("addExpenseSub")}</small></button>
          <button onClick={() => open.tx({ mode: "income" })}><span className="quick-icon"><ArrowDownLeft size={20} /></span><b>{t("income")}</b><small>{t("addIncomeSub")}</small></button>
          <button onClick={() => open.tx({ mode: "transfer" })}><span className="quick-icon"><ArrowLeftRight size={20} /></span><b>{t("transfer")}</b><small>{t("addTransferSub")}</small></button>
        </div>
      </Sheet>

      <PremiumSheet c={c} open={premiumOpen} onClose={() => setPremiumOpen(false)} />
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} t={t} />
      <TxSheet c={c} state={txS} onClose={() => setTxS(null)} />
      <AccountSheet c={c} state={accS} onClose={() => setAccS(null)} />
      <GoalSheet c={c} state={goalS} onClose={() => setGoalS(null)} />
      <SavingsSheet c={c} goal={savS} onClose={() => setSavS(null)} />
      <BudgetSheet c={c} state={budS} month={month} onClose={() => setBudS(null)} />
      <BillSheet c={c} state={billS} onClose={() => setBillS(null)} />
      <PayBillSheet c={c} bill={payS} onClose={() => setPayS(null)} />
      <RecurringSheet c={c} state={recS} onClose={() => setRecS(null)} />
      <CategorySheet c={c} state={catS} onClose={() => setCatS(null)} />
    </main>
  );
}
