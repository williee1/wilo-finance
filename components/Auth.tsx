"use client";

import { useState, type FormEvent } from "react";
import { Eye, Globe } from "lucide-react";
import { InstallButton, InstallSheet } from "./install";
import type { Wilo } from "@/lib/useWilo";
import { authError, type T } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

type Mode = "login" | "signup" | "forgot";

export function Auth({ w, t, lang }: { w: Wilo; t: T; lang: Lang }) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null); setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await w.supabase.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: window.location.origin } });
        if (error) setMsg({ text: authError(error.message, t) });
        else if (!data.session) { setMsg({ text: t("signupDone"), ok: true }); setMode("login"); }
      } else if (mode === "login") {
        const { error } = await w.supabase.auth.signInWithPassword({ email, password });
        if (error) setMsg({ text: authError(error.message, t) });
      } else {
        const { error } = await w.supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        setMsg(error ? { text: authError(error.message, t) } : { text: t("resetSent"), ok: true });
      }
    } catch (err) {
      setMsg({ text: authError(err instanceof Error ? err.message : "", t) });
    }
    setBusy(false);
  }

  const switchTo = (m: Mode) => { setMode(m); setMsg(null); };

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="brand"><img src="/icon-192.png" alt="WILO" width={64} height={64} style={{ borderRadius: 16 }} /><div><b>WILO<span>✦</span></b><small>PERSONAL FINANCE</small></div></div>
        <div className="auth-copy">
          {mode === "forgot"
            ? <><h1>{t("resetTitle")}</h1><p>{t("resetHint")}</p></>
            : <><h1>{t("heroTitle").split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}</h1><p>{t("tagline")}</p></>}
        </div>
        <form onSubmit={submit} className="auth-form">
          {mode === "signup" && <label className="field"><span>{t("nickname")}</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("nicknamePh")} autoComplete="nickname" required /></label>}
          <label className="field"><span>{t("email")}</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" autoComplete="email" inputMode="email" required /></label>
          {mode !== "forgot" && (
            <label className="field">
              <span className="row-between">{t("password")}{mode === "login" && <button type="button" className="text-btn inline" onClick={() => switchTo("forgot")}>{t("forgot")}</button>}</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("passwordPh")} minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} required />
            </label>
          )}
          {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="alert">{msg.text}</p>}
          <button className="primary full big" disabled={busy}>{mode === "login" ? t("login") : mode === "signup" ? t("signup") : t("sendReset")}</button>
        </form>
        {mode === "forgot"
          ? <p className="switch-auth"><button onClick={() => switchTo("login")}>{t("backToLogin")}</button></p>
          : <p className="switch-auth">{mode === "login" ? t("noAccount") : t("haveAccount")} <button onClick={() => switchTo(mode === "login" ? "signup" : "login")}>{mode === "login" ? t("signupLink") : t("loginLink")}</button></p>}
        <button className="secondary full big" onClick={w.startDemo}><Eye size={16} /> {t("tryDemo")}</button>
        <div className="lang-switch">
          <button className={lang === "id" ? "chosen" : ""} onClick={() => w.setLang("id")}><Globe size={13} /> Indonesia</button>
          <button className={lang === "en" ? "chosen" : ""} onClick={() => w.setLang("en")}>English</button>
        </div>
        <InstallButton className="text-btn install-link" t={t} onIos={() => setIosHelp(true)} />
        <div className="auth-foot">{t("privateFoot")}</div>
      </section>
      <InstallSheet open={iosHelp} onClose={() => setIosHelp(false)} t={t} />
    </main>
  );
}

export function RecoverySheet({ w, t }: { w: Wilo; t: T }) {
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await w.supabase.auth.updateUser({ password: pw });
    if (error) setMsg({ text: authError(error.message, t) });
    else { setMsg({ text: t("passwordUpdated"), ok: true }); setTimeout(() => w.setRecovery(false), 1200); }
  }
  return (
    <div className="modal-backdrop">
      <form className="modal small" onSubmit={submit}>
        <h2>{t("setNewPassword")}</h2>
        <p className="hint">{t("setNewPasswordHint")}</p>
        <label className="field"><span>{t("newPassword")}</span><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} required autoFocus autoComplete="new-password" placeholder={t("passwordPh")} /></label>
        {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`}>{msg.text}</p>}
        <button className="primary full big">{t("save")}</button>
      </form>
    </div>
  );
}
