 "use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase";
import {
  Activity, ArrowDownLeft, ArrowUpRight, BarChart3, Bell, CalendarDays,
  ChevronDown, CircleHelp, CreditCard, LayoutDashboard, LogOut, Plus,
  Settings, Target, Tags, Wallet, X, Menu, Trash2, RefreshCw
} from "lucide-react";

type Profile = { id: string; display_name: string | null; currency: string };
type Account = { id: string; name: string; account_type: string; opening_balance: number; currency: string };
type Category = { id: string; name: string; kind: "income" | "expense"; icon: string };
type Tx = { id: string; title: string; amount: number; kind: "income" | "expense"; occurred_at: string; note: string | null; account_id: string; category_id: string; accounts?: { name: string } | null; categories?: { name: string } | null };
type Goal = { id: string; name: string; target_amount: number; current_amount: number; target_date: string | null };

const supabase = createClient();
const idr = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); };
const today = () => new Date().toISOString().slice(0, 10);

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [page, setPage] = useState("Dashboard");
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [showTx, setShowTx] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [form, setForm] = useState({ title: "", amount: "", kind: "expense", account_id: "", category_id: "", occurred_at: today(), note: "" });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setProfile(null); setAccounts([]); setTransactions([]); setGoals([]); setLoading(false); }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session?.user) loadData(); }, [session?.user?.id]);

  async function loadData() {
    setLoading(true); setMessage("");
    const uid = session.user.id;
    const [p, a, c, t, g] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).single(),
      supabase.from("accounts").select("*").order("created_at"),
      supabase.from("categories").select("*").order("name"),
      supabase.from("transactions").select("*, accounts(name), categories(name)").gte("occurred_at", monthStart()).order("occurred_at", { ascending: false }).limit(100),
      supabase.from("savings_goals").select("*").order("created_at", { ascending: false })
    ]);
    if (p.data) setProfile(p.data);
    if (a.data) { setAccounts(a.data); if (a.data[0]) setForm(f => ({ ...f, account_id: f.account_id || a.data[0].id })); }
    if (c.data) setCategories(c.data);
    if (t.data) setTransactions(t.data);
    if (g.data) setGoals(g.data);
    const errors = [p.error, a.error, c.error, t.error, g.error].filter(Boolean);
    if (errors.length) setMessage("Sebagian data belum tersedia. Pastikan SQL WILO sudah dijalankan di Supabase.");
    setLoading(false);
  }

  async function authenticate(e: React.FormEvent) {
    e.preventDefault(); setMessage("");
    if (authMode === "signup") {
      const { error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name } } });
      setMessage(error ? error.message : "Akun dibuat. Periksa email untuk konfirmasi jika verifikasi email diaktifkan.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
    }
  }

  async function addTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.user || !form.account_id || !form.category_id || Number(form.amount) <= 0) {
      setMessage("Lengkapi rekening, kategori, dan nominal yang valid."); return;
    }
    const { error } = await supabase.from("transactions").insert({
      user_id: session.user.id, title: form.title.trim(), amount: Number(form.amount),
      kind: form.kind, account_id: form.account_id, category_id: form.category_id,
      occurred_at: new Date(form.occurred_at + "T12:00:00").toISOString(), note: form.note || null
    });
    if (error) { setMessage(error.message); return; }
    setShowTx(false); setForm(f => ({ ...f, title: "", amount: "", note: "" })); await loadData();
  }

  async function removeTransaction(id: string) {
    if (!confirm("Hapus transaksi ini?")) return;
    const { error } = await supabase.from("transactions").delete().eq("id", id);
    if (error) setMessage(error.message); else await loadData();
  }

  const totals = useMemo(() => {
    const income = transactions.filter(t => t.kind === "income").reduce((s,t)=>s+Number(t.amount),0);
    const expense = transactions.filter(t => t.kind === "expense").reduce((s,t)=>s+Number(t.amount),0);
    const balance = accounts.reduce((s,a)=>s+Number(a.opening_balance),0) + income - expense;
    return { income, expense, balance };
  }, [transactions, accounts]);

  const nav = [
    ["Dashboard", LayoutDashboard], ["Transactions", Activity], ["Budgets", Wallet],
    ["Savings Goals", Target], ["Bills & Recurring", CalendarDays], ["Reports", BarChart3],
    ["Categories", Tags], ["Accounts", CreditCard], ["Settings", Settings]
  ] as const;

  if (!session) return <main className="auth-wrap">
    <section className="auth-card">
      <div className="brand"><Image src="/wilo-mascot.png" alt="WILO mascot" width={76} height={76}/><div><b>WILO<span>✦</span></b><small>PERSONAL FINANCE</small></div></div>
      <div className="auth-copy"><h1>Money, meet your<br/>new little buddy.</h1><p>Catat uangmu. Pahami kebiasaanmu. Pelan-pelan jadi lebih tenang.</p></div>
      <form onSubmit={authenticate} className="auth-form">
        {authMode === "signup" && <label>Nama panggilan<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nama kamu" required/></label>}
        <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@email.com" required/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 8 karakter" minLength={8} required/></label>
        <button className="primary full">{authMode === "login" ? "Masuk ke WILO" : "Buat akun WILO"}</button>
      </form>
      {message && <p className="notice">{message}</p>}
      <p className="switch-auth">{authMode === "login" ? "Belum punya akun?" : "Sudah punya akun?"} <button onClick={()=>{setAuthMode(authMode==="login"?"signup":"login");setMessage("");}}>{authMode==="login"?"Daftar":"Masuk"}</button></p>
      <div className="auth-foot">PRIVATE BY DESIGN · YOUR MONEY STAYS YOURS</div>
    </section>
  </main>;

  const firstName = profile?.display_name || session.user.email?.split("@")[0] || "teman";
  const expenses = transactions.filter(t => t.kind === "expense");
  const grouped = categories.filter(c=>c.kind==="expense").map(c=>({ ...c, total: expenses.filter(t=>t.category_id===c.id).reduce((s,t)=>s+Number(t.amount),0) })).filter(c=>c.total>0).sort((a,b)=>b.total-a.total);
  const maxCat = Math.max(...grouped.map(c=>c.total),1);

  return <main className="shell">
    <aside className={`sidebar ${mobileNav?"open":""}`}>
      <div className="brand side-brand"><Image src="/wilo-mascot.png" alt="WILO mascot" width={54} height={54}/><div><b>WILO<span>✦</span></b><small>PERSONAL FINANCE</small></div></div>
      <div className="nav-label">MENU</div>
      {nav.map(([label, Icon])=><button key={label} className={`nav-item ${page===label?"active":""}`} onClick={()=>{setPage(label);setMobileNav(false);}}><Icon size={18}/>{label}</button>)}
      <div className="sidebar-bottom"><div className="mini-mascot"><Image src="/wilo-mascot.png" alt="" width={116} height={116}/><p>Small steps.<br/>Better money days.</p></div><button className="nav-item" onClick={()=>supabase.auth.signOut()}><LogOut size={18}/>Keluar</button></div>
    </aside>
    <section className="main">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMobileNav(!mobileNav)}><Menu/></button><div><div className="eyebrow">PERSONAL FINANCE / {page.toUpperCase()}</div><h1>{page==="Dashboard"?`Hai, ${firstName}!` : page}</h1><p>{page==="Dashboard"?"Yuk cek keuangan kamu hari ini.":"Semua catatan keuanganmu, tersusun rapi."}</p></div><div className="top-actions"><span className="month-pill"><CalendarDays size={16}/> {new Date().toLocaleDateString("id-ID",{month:"long",year:"numeric"})}</span><button className="icon-btn" title="Muat ulang" onClick={loadData}><RefreshCw size={18}/></button><div className="avatar">{firstName.slice(0,1).toUpperCase()}</div></div></header>
      {message && <div className="notice">{message}<button onClick={()=>setMessage("")}><X size={15}/></button></div>}
      {loading ? <div className="loading">WILO lagi merapikan catatanmu…</div> : page==="Dashboard" ? <>
        <section className="stats">
          <article className="balance-card"><div className="stat-head">TOTAL BALANCE <Wallet size={18}/></div><strong>{idr(totals.balance)}</strong><small>Saldo awal rekening + transaksi bulan ini</small><span className="balance-spark">↗</span></article>
          <article className="stat-card"><div className="stat-head"><ArrowDownLeft/> INCOME</div><strong>{idr(totals.income)}</strong><small>Pemasukan bulan ini</small></article>
          <article className="stat-card"><div className="stat-head"><ArrowUpRight/> EXPENSE</div><strong>{idr(totals.expense)}</strong><small>Pengeluaran bulan ini</small></article>
          <article className="stat-card"><div className="stat-head"><Target/> SAVINGS GOALS</div><strong>{goals.length}</strong><small>Target aktif</small></article>
        </section>
        <section className="content-grid">
          <article className="panel category-panel"><div className="panel-head"><div><h2>Expense overview</h2><p>Pengeluaran berdasarkan kategori</p></div><span className="tag">BULAN INI</span></div>
            {grouped.length ? grouped.slice(0,6).map(c=><div className="category-row" key={c.id}><span>{c.name}</span><div className="bar"><i style={{width:`${c.total/maxCat*100}%`}}/></div><b>{idr(c.total)}</b></div>) : <div className="empty">Belum ada pengeluaran. WILO siap mencatat transaksi pertamamu.</div>}
          </article>
          <article className="panel budget-panel"><div className="panel-head"><div><h2>Quick actions</h2><p>Catat tanpa ribet</p></div></div><button className="quick-action" onClick={()=>{setForm(f=>({...f,kind:"expense"}));setShowTx(true);}}><span className="quick-icon"><ArrowUpRight/></span><span><b>Tambah pengeluaran</b><small>Catat uang keluar</small></span><Plus/></button><button className="quick-action" onClick={()=>{setForm(f=>({...f,kind:"income"}));setShowTx(true);}}><span className="quick-icon"><ArrowDownLeft/></span><span><b>Tambah pemasukan</b><small>Catat uang masuk</small></span><Plus/></button><div className="mascot-note"><Image src="/wilo-mascot.png" alt="" width={76} height={76}/><p>“Yang penting dicatat dulu. Nanti kita pahami bareng.”</p></div></article>
          <article className="panel transactions-panel"><div className="panel-head"><div><h2>Recent transactions</h2><p>Transaksi bulan ini</p></div><button className="text-btn" onClick={()=>setPage("Transactions")}>Lihat semua →</button></div>
            {transactions.length ? transactions.slice(0,6).map(t=><div className="transaction" key={t.id}><div className={`tx-icon ${t.kind}`}>{t.kind==="income"?<ArrowDownLeft size={18}/>:<ArrowUpRight size={18}/>}</div><div className="tx-main"><b>{t.title}</b><small>{t.categories?.name || "Tanpa kategori"} · {new Date(t.occurred_at).toLocaleDateString("id-ID",{day:"numeric",month:"short"})}</small></div><strong className={t.kind}>{t.kind==="income"?"+":"−"} {idr(Number(t.amount))}</strong><button className="delete-btn" title="Hapus" onClick={()=>removeTransaction(t.id)}><Trash2 size={15}/></button></div>) : <div className="empty">Belum ada transaksi bulan ini.</div>}
          </article>
          <article className="panel goals-panel"><div className="panel-head"><div><h2>Savings goals</h2><p>Langkah kecil menuju target</p></div><button className="text-btn" onClick={()=>setPage("Savings Goals")}>Lihat semua →</button></div>
            {goals.length ? goals.slice(0,4).map(g=><div className="goal" key={g.id}><div><b>{g.name}</b><small>{idr(g.current_amount)} / {idr(g.target_amount)}</small></div><strong>{Math.min(100,Math.round(g.current_amount/g.target_amount*100))}%</strong><div className="goal-track"><i style={{width:`${Math.min(100,g.current_amount/g.target_amount*100)}%`}}/></div></div>) : <div className="empty">Belum ada target tabungan.</div>}
          </article>
        </section>
      </> : page==="Transactions" ? <section className="panel page-panel"><div className="panel-head"><div><h2>All transactions</h2><p>Catatan transaksi bulan ini</p></div><button className="primary" onClick={()=>setShowTx(true)}><Plus size={16}/> Tambah transaksi</button></div>{transactions.map(t=><div className="transaction" key={t.id}><div className={`tx-icon ${t.kind}`}>{t.kind==="income"?<ArrowDownLeft/>:<ArrowUpRight/>}</div><div className="tx-main"><b>{t.title}</b><small>{t.categories?.name} · {t.accounts?.name} · {new Date(t.occurred_at).toLocaleDateString("id-ID")}</small></div><strong className={t.kind}>{t.kind==="income"?"+":"−"} {idr(t.amount)}</strong><button className="delete-btn" onClick={()=>removeTransaction(t.id)}><Trash2 size={15}/></button></div>)}</section> : page==="Accounts" ? <section className="panel page-panel"><div className="panel-head"><div><h2>Your accounts</h2><p>Rekening, cash, dan e-wallet</p></div></div>{accounts.map(a=><div className="account-row" key={a.id}><CreditCard/><div><b>{a.name}</b><small>{a.account_type}</small></div><strong>{idr(a.opening_balance)}</strong></div>)}<p className="hint">Penambahan dan pengelolaan rekening tersedia melalui Supabase pada starter build ini.</p></section> : page==="Savings Goals" ? <section className="panel page-panel"><div className="panel-head"><div><h2>Your savings goals</h2><p>Target yang sedang kamu kejar</p></div></div>{goals.map(g=><div className="goal large" key={g.id}><div><b>{g.name}</b><small>{idr(g.current_amount)} / {idr(g.target_amount)}</small></div><strong>{Math.min(100,Math.round(g.current_amount/g.target_amount*100))}%</strong><div className="goal-track"><i style={{width:`${Math.min(100,g.current_amount/g.target_amount*100)}%`}}/></div></div>)}</section> : <section className="panel page-panel"><div className="panel-head"><div><h2>{page}</h2><p>Modul ini masuk tahap berikutnya setelah fondasi transaksi aktif.</p></div></div><div className="coming"><Image src="/wilo-mascot.png" alt="" width={130} height={130}/><h3>WILO is getting ready.</h3><p>Fondasi akun dan transaksi sudah disiapkan. Modul {page.toLowerCase()} akan dilanjutkan pada iterasi berikutnya.</p></div></section>}
    </section>
    {showTx && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowTx(false);}}><form className="modal" onSubmit={addTransaction}><div className="modal-head"><div><span className="eyebrow">NEW RECORD</span><h2>Tambah transaksi</h2></div><button type="button" className="icon-btn" onClick={()=>setShowTx(false)}><X/></button></div>
      <div className="kind-switch"><button type="button" className={form.kind==="expense"?"chosen":""} onClick={()=>setForm(f=>({...f,kind:"expense"}))}>Pengeluaran</button><button type="button" className={form.kind==="income"?"chosen":""} onClick={()=>setForm(f=>({...f,kind:"income"}))}>Pemasukan</button></div>
      <label>Nama transaksi<input value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} placeholder="Contoh: Makan siang" required/></label>
      <label>Nominal (IDR)<input type="number" min="1" step="1" value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))} placeholder="50000" required/></label>
      <div className="form-two"><label>Rekening<select value={form.account_id} onChange={e=>setForm(f=>({...f,account_id:e.target.value}))} required><option value="">Pilih rekening</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>Kategori<select value={form.category_id} onChange={e=>setForm(f=>({...f,category_id:e.target.value}))} required><option value="">Pilih kategori</option>{categories.filter(c=>c.kind===form.kind).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
      <label>Tanggal<input type="date" value={form.occurred_at} onChange={e=>setForm(f=>({...f,occurred_at:e.target.value}))} required/></label>
      <label>Catatan (opsional)<textarea value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))} placeholder="Tambahkan detail…"/></label>
      <button className="primary full">Simpan transaksi</button>
    </form></div>}
  </main>;
}