"use client";

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, Check } from "lucide-react";
import type { T } from "@/lib/i18n";
import { Sheet } from "./ui";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Install state: Chrome/Edge/Android give a prompt; iPhone/iPad need Share → Add to Home Screen. */
export function useInstall() {
  const [evt, setEvt] = useState<PromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(!!standalone);
    const ua = navigator.userAgent;
    setIos(/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as PromptEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);
  const available = !installed && (!!evt || ios);
  async function install(): Promise<"prompted" | "ios" | "none"> {
    if (evt) { await evt.prompt(); const c = await evt.userChoice; if (c.outcome === "accepted") setInstalled(true); setEvt(null); return "prompted"; }
    return ios ? "ios" : "none";
  }
  return { available, installed, ios, install };
}

export function InstallSheet({ open, onClose, t }: { open: boolean; onClose: () => void; t: T }) {
  return (
    <Sheet open={open} onClose={onClose} eyebrow="WILO" title={t("installTitle")} closeLabel={t("close")}>
      <div className="install-hero">
        <img src="/icon-192.png" alt="" width={72} height={72} />
        <p>{t("installHint")}</p>
      </div>
      <ol className="install-steps">
        <li><span className="step-icon"><Share size={18} aria-hidden /></span>{t("iosStep1")}</li>
        <li><span className="step-icon"><SquarePlus size={18} aria-hidden /></span>{t("iosStep2")}</li>
        <li><span className="step-icon"><Check size={18} aria-hidden /></span>{t("iosStep3")}</li>
      </ol>
      <button className="primary full big" onClick={onClose}>{t("close")}</button>
    </Sheet>
  );
}

export function InstallButton({ className, t, onIos }: { className: string; t: T; onIos: () => void }) {
  const inst = useInstall();
  if (!inst.available) return null;
  return (
    <button className={className} onClick={async () => { if ((await inst.install()) === "ios") onIos(); }}>
      <Download size={18} aria-hidden /> {t("installApp")}
    </button>
  );
}
