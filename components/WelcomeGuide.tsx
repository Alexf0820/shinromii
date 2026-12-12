"use client";

import { useEffect, useLayoutEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { switchDemoMode } from "@/lib/shinromii-demo-mode";

// UI preference only: never part of the notebook or its backup.
const WELCOME_KEY = "SHINROMII::ui::welcomeVersion";
const WELCOME_VERSION = 1;
const OPEN_EVENT = "shinromii:open-welcome";

export function ReopenWelcome({ label = "はじめての方へ" }: { label?: string }) {
  return <button type="button" className="action-button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>{label}</button>;
}

export function WelcomeGuide({ allowAutomatic = false, onStart }: { allowAutomatic?: boolean; onStart?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const dismissed = useRef(false);
  const manual = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const show = () => { manual.current = true; setError(""); setOpen(true); };
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);
  useLayoutEffect(() => {
    if (!allowAutomatic || pathname !== "/" || dismissed.current) return;
    let seen = 0;
    try { seen = Number(window.localStorage.getItem(WELCOME_KEY) || 0); } catch { /* Keep welcome usable without storage. */ }
    if (!Number.isFinite(seen) || seen < WELCOME_VERSION) { manual.current = false; setOpen(true); }
  }, [allowAutomatic, pathname]);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (open && element?.isConnected && !element.open) element.showModal();
  }, [open]);

  function dismiss() {
    dismissed.current = true;
    if (!manual.current) {
      try { window.localStorage.setItem(WELCOME_KEY, String(WELCOME_VERSION)); } catch { /* Session remains usable. */ }
    }
    setOpen(false);
  }

  if (!open) return null;
  return <dialog ref={dialog} className="grade-reference-dialog welcome-guide" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); dismiss(); }} onClose={dismiss}>
    <p className="welcome-kicker">SHINROMii へようこそ</p>
    <h2 id={titleId}>わたしの進路ノート</h2>
    <p>成績、気になる学校、相談メモを<br />登録なしでひとつにまとめられます。</p>
    <div className="welcome-guide-actions">
      {onStart ? <button type="button" className="welcome-guide-primary" autoFocus onClick={() => {
        dismiss();
        onStart();
      }}>自分のノートを作る</button> : <button type="button" className="welcome-guide-primary" autoFocus onClick={dismiss}>ノートに戻る</button>}
      <button type="button" onClick={() => {
        dismiss();
        try { switchDemoMode(true); } catch { setError("デモを開けませんでした。端末の保存設定をご確認ください。"); setOpen(true); }
      }}>デモを試す</button>
    </div>
    <p className="welcome-guide-note">このブラウザに保存します。共用端末では利用者を分けてください。デモは架空の記録で試せます。</p>
    <div className="welcome-guide-more">
      <button type="button" onClick={() => { dismiss(); router.push("/guide"); }}>使い方を見る</button>
      <button type="button" onClick={dismiss}>閉じる</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </dialog>;
}
