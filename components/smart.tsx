"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Lock, Mic, Sparkles, Square } from "lucide-react";
import type { Ctx } from "./forms";
import { learnFromHistory, parseSmart, type Draft } from "@/lib/smartInput";

type Recognition = { lang: string; interimResults: boolean; maxAlternatives: number; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function getRecognition(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useHistory(c: Ctx) {
  return useMemo(() => learnFromHistory(c.w.data.transactions), [c.w.data.transactions]);
}

/** "Type or talk" box: turns a sentence into a transaction draft. Premium. */
export function SmartBox({ c, onDraft, onUpgrade, autoFocus = false, initial = "" }: {
  c: Ctx; onDraft: (d: Draft, text: string) => void; onUpgrade: () => void; autoFocus?: boolean; initial?: string;
}) {
  const { w, t, lang, plan } = c;
  const [text, setText] = useState(initial);
  const [listening, setListening] = useState(false);
  const [msg, setMsg] = useState("");
  const recRef = useRef<Recognition | null>(null);
  const history = useHistory(c);

  useEffect(() => () => recRef.current?.abort(), []);

  if (!plan.premium) {
    return (
      <button type="button" className="smart-locked" onClick={onUpgrade}>
        <Sparkles size={16} aria-hidden /> <span>{t("smartLocked")}</span> <span className="pill"><Lock size={12} aria-hidden /> {t("premium")}</span>
      </button>
    );
  }

  function run(value: string) {
    const v = value.trim();
    if (!v) return;
    const d = parseSmart(v, w.data.accounts, w.data.categories, history);
    if (!d.amount) { setMsg(t("smartNothing")); return; }
    setMsg("");
    onDraft(d, v);
  }
  function submit(e: FormEvent) { e.preventDefault(); run(text); }

  function toggleMic() {
    if (listening) { recRef.current?.stop(); return; }
    const R = getRecognition();
    if (!R) { setMsg(t("micUnsupported")); return; }
    const rec = new R();
    rec.lang = lang === "id" ? "id-ID" : "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript || "";
      setText(said);
      run(said);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => { setListening(false); setMsg(t("micUnsupported")); };
    recRef.current = rec;
    setMsg("");
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  }

  return (
    <form className="smart-box" onSubmit={submit}>
      <div className="smart-row">
        <Sparkles size={18} aria-hidden className="smart-spark" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? t("listening") : t("smartPh")}
          aria-label={t("smartPh")} autoFocus={autoFocus} enterKeyHint="go" autoComplete="off" />
        <button type="button" className={`icon-btn sm ${listening ? "rec" : ""}`} onClick={toggleMic} aria-label={listening ? t("listening") : t("mic")}>
          {listening ? <Square size={14} /> : <Mic size={16} />}
        </button>
        <button className="primary small" disabled={!text.trim()}>{t("smartFill")}</button>
      </div>
      <p className={`smart-hint ${msg ? "warn" : ""}`}>{msg || t("smartHint")}</p>
    </form>
  );
}
