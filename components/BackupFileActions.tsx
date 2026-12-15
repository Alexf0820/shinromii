"use client";

import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { UiIcon } from "@/components/UiIcon";
import { buildShinromiiBackup, formatBackupFileName, parseShinromiiBackupJson } from "@/lib/shinromii-backup";
import { canShareBackupFile, downloadBackupFile, shareBackupFile } from "@/lib/backup-delivery";
import { getLocalShinromiiStorageRepository } from "@/lib/shinromii-storage-local-repository";
import { isDemoMode, scopedStorageKey } from "@/lib/shinromii-demo-mode";
import { isLockedBackup, lockBackup, unlockBackup, MIN_BACKUP_PASSWORD_LENGTH, MAX_BACKUP_PASSWORD_LENGTH } from "@/lib/private-backup";
import { assertUnchanged, writeNotebook } from "@/lib/notebook-writes";
import { checkNotebookReadable, notebookRevision, saveShinromiiStorage, type ShinromiiStorage } from "@/lib/shinromii-storage";

const repository = getLocalShinromiiStorageRepository();
// 10 MB (10,000,000 bytes). Check before reading or parsing the file.
const MAX_BACKUP_FILE_BYTES = 10_000_000;
const CREATED_KEY = "SHINROMII::ui::backup-file-created::v1";
const displayDate = (value: string) => Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("ja-JP", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "不明";
type PendingRestore = { revision: string | null; name: string; createdAt: string; storage: ShinromiiStorage };

function BackupPasswordInput({ inputRef, creating, busy, onSubmit, onInput }: {
  inputRef: RefObject<HTMLInputElement | null>;
  creating: boolean;
  busy: boolean;
  onSubmit: () => Promise<void>;
  onInput: () => void;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const mask = () => setVisible(false);
    window.addEventListener("blur", mask);
    document.addEventListener("visibilitychange", mask);
    return () => {
      window.removeEventListener("blur", mask);
      document.removeEventListener("visibilitychange", mask);
    };
  }, [visible]);

  function submit() {
    if (busy) return;
    setVisible(false);
    void onSubmit();
  }

  return <>
    <div className="field-block">
      <label htmlFor={id}>{creating ? "パスワード（" + MIN_BACKUP_PASSWORD_LENGTH + "文字以上）" : "保存時のパスワード"}</label>
      <div className="backup-password">
        <input id={id} ref={inputRef} className="text-input" type={visible ? "text" : "password"}
          autoComplete={creating ? "new-password" : "off"} autoCapitalize="none" autoCorrect="off"
          spellCheck={false} maxLength={MAX_BACKUP_PASSWORD_LENGTH} readOnly={busy} enterKeyHint="done"
          aria-describedby={creating ? id + "-hint" : undefined} onInput={onInput}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
            event.preventDefault();
            submit();
          }} />
        <button type="button" aria-controls={id} aria-label={visible ? "パスワードを隠す" : "パスワードを表示"}
          disabled={busy} onClick={() => setVisible(shown => !shown)}>{visible ? "隠す" : "表示"}</button>
      </div>
      {creating && <span id={id + "-hint"} className="backup-small">日本語も使えます。忘れると復元できないので、「表示」で入力内容を確認してください。</span>}
    </div>
    <button type="button" className="action-button primary" disabled={busy} onClick={submit}>
      {busy ? "処理中…" : creating ? "暗号化する" : "内容を確認する"}
    </button>
  </>;
}

export function BackupFileActions({ restoreOnly = false, preview = false, onRestored }: {
  restoreOnly?: boolean;
  preview?: boolean;
  onRestored?: (storage: ShinromiiStorage) => void | Promise<void>;
}) {
  const [panel, setPanel] = useState<"save" | "restore" | "unlock" | null>(null);
  const [locked, setLocked] = useState(false);
  const [protect, setProtect] = useState(false);
  const [encrypted, setEncrypted] = useState<{ text: string; name: string } | null>(null);
  const password = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState<PendingRestore | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [message, setMessage] = useState("");
  const [lastCreated, setLastCreated] = useState<string | null>(null);
  const [share, setShare] = useState(false);
  const [ios, setIos] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    try { setLastCreated(localStorage.getItem(scopedStorageKey(CREATED_KEY))); } catch { /* UI history is optional. */ }
  }, []);
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
    if (panel && dialog.current) dialog.current.scrollTop = 0;
  }, [panel]);
  function reset() {
    setPanel(null); setPending(null); setFile(null); setEncrypted(null);
    setLocked(false); setProtect(false); setShare(false);
  }
  function close() { if (!running.current) { dialog.current?.close(); reset(); } }

  function stageFile(prepared: File) {
    if (prepared.size > MAX_BACKUP_FILE_BYTES) throw new Error("復元できる上限を超えています。");
    setFile(prepared);
    setShare((ios || /Android/.test(navigator.userAgent)) && canShareBackupFile(prepared));
  }

  async function encrypt() {
    if (!file || running.current) return;
    const value = password.current?.value ?? "";
    running.current = true; setBusy(true); setMessage("");
    try {
      const payload = await lockBackup(await file.text(), value);
      stageFile(new File([payload], file.name.replace(/\.json$/, "-locked.json"), { type: "application/json" }));
      setLocked(true);
      setMessage("暗号化しました。次にファイルを保存してください。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暗号化できませんでした。");
    } finally { running.current = false; setBusy(false); }
  }

  async function prepareBackup() {
    if (running.current) return;
    running.current = true; setBusy(true); setMessage("");
    try {
      checkNotebookReadable();
      const current = await repository.loadStorage({ mode: "readonly" });
      const date = new Date();
      const prepared = new File([JSON.stringify(buildShinromiiBackup(current, date.toISOString()), null, 2)], formatBackupFileName(date), { type: "application/json" });
      stageFile(prepared);
      setPanel("save");
    } catch { setMessage("バックアップファイルを作成できませんでした。現在のデータは変更していません。もう一度お試しください。"); }
    finally { running.current = false; setBusy(false); }
  }

  async function deliver(useShare: boolean) {
    if (!file || running.current || (protect && !locked)) return;
    running.current = true; setBusy(true); setMessage("");
    try {
      if (useShare) {
        const result = await shareBackupFile(file);
        if (result === "cancelled") { setMessage("保存先の選択をキャンセルしました。"); return; }
        setMessage("共有画面を閉じました。ファイルの保存先をご確認ください。");
      } else {
        downloadBackupFile(file);
        setMessage("バックアップファイルを作成し、ブラウザに渡しました。保存先をご確認ください。保存完了はSHINROMiiから確認できません。");
      }
      const created = new Date(file.lastModified).toISOString();
      setLastCreated(created);
      try { localStorage.setItem(scopedStorageKey(CREATED_KEY), created); } catch { /* optional UI hint */ }
    } catch { setMessage("保存先の画面を開けませんでした。「通常のダウンロードで保存」をお試しください。現在のデータは変更していません。"); }
    finally { running.current = false; setBusy(false); }
  }

  function previewRestore(text: string, name: string) {
    const parsed = parseShinromiiBackupJson(text);
    if (!parsed.ok) { setMessage(parsed.error); return; }
    if (!isDemoMode() && parsed.storage.meta?.isSample) {
      setMessage("デモのバックアップです。デモに切り替えてから読み込んでください。");
      return;
    }
    setPending({ name, createdAt: parsed.backup.createdAt, storage: parsed.storage, revision: notebookRevision() });
    setEncrypted(null);
    setPanel("restore");
  }

  async function decrypt() {
    if (!encrypted || running.current) return;
    running.current = true; setBusy(true); setMessage("");
    try {
      const plain = await unlockBackup(encrypted.text, password.current?.value ?? "");
      previewRestore(plain, encrypted.name);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ファイルを確認してください。");
    } finally { running.current = false; setBusy(false); }
  }

  async function readBackup(selected?: File) {
    if (!selected || running.current) return;
    running.current = true; setBusy(true); setMessage("");
    try {
      if (selected.size > MAX_BACKUP_FILE_BYTES) {
        setMessage("このバックアップファイルは大きすぎるため読み込めません。SHINROMiiから作成した正しいバックアップファイルか確認してください。");
        return;
      }
      const text = await selected.text();
      if (isLockedBackup(text)) {
        setEncrypted({text, name: selected.name});
        setPanel("unlock");
      } else {
        previewRestore(text, selected.name);
      }
    } catch { setMessage("ファイルを読み込めませんでした。現在のデータは変更していません。"); }
    finally { running.current = false; setBusy(false); }
  }

  async function restore() {
    if (!pending || running.current || preview) return;
    running.current = true; setBusy(true);
    try {
      await writeNotebook(() => {
        assertUnchanged(pending.revision, notebookRevision());
        saveShinromiiStorage(pending.storage);
      });
    } catch {
      setMessage("復元を中止しました。別のタブでの更新や空き容量を確認し、ファイルを選び直してください。");
      running.current = false; setBusy(false); return;
    }
    const restored = pending.storage;
    running.current = false; setBusy(false); close();
    setMessage("バックアップから復元しました。");
    try { await onRestored?.(restored); } catch { setMessage("復元しました。画面を再読み込みしてご確認ください。"); }
  }

  return <div className="backup-file-actions">
    <div className="action-row">
      {!restoreOnly && <button type="button" className="action-button primary" disabled={busy} onClick={() => void prepareBackup()}><UiIcon name="download" className="action-icon" />バックアップを保存</button>}
      <button type="button" className="action-button" disabled={busy || preview} onClick={() => { setMessage(""); input.current?.click(); }}><UiIcon name="upload" className="action-icon" />バックアップから復元</button>
    </div>
    <input ref={input} type="file" accept="application/json,.json" hidden onChange={event => { void readBackup(event.target.files?.[0]); event.target.value = ""; }} />
    {!restoreOnly && lastCreated && <p className="backup-small">前回の書き出し：{displayDate(lastCreated)}{isDemoMode() ? "（デモ）" : ""}<br />保存完了の記録ではありません。保存先にファイルがあるかご確認ください。</p>}
    {message && !panel && <p role="status" className="info-strip">{message}</p>}
    {panel && <dialog ref={dialog} className="grade-reference-dialog backup-dialog" aria-labelledby={titleId} onCancel={event => { if (running.current) event.preventDefault(); }} onClose={reset}>
      <h2 id={titleId}>{panel === "save" ? "バックアップを保存します" : "バックアップから復元"}</h2>
      {panel === "unlock" ? <>
        <p className="backup-filename">{encrypted?.name}</p>
        <BackupPasswordInput inputRef={password} creating={false} busy={busy} onSubmit={decrypt} onInput={() => setMessage("")} />
      </> : panel === "save" && file ? <>
        <p>{isDemoMode() ? "デモ用の控えです。" : "機種変更や復元に使う、ノート全体の控えです。"}</p>
        <p className={locked ? "info-strip" : "backup-warning"}>
          成績、資格、学校候補、学校見学の記録と評価、相談メモの全文、プロフィール、添付ファイル名を含みます。
          {locked ? "パスワードで保護されています。" : "暗号化せずに渡すと、受け取った人がすべて読めます。"}
        </p>
        {!locked && <label className="safe-check"><input type="checkbox" checked={protect} disabled={busy} onChange={event => { setProtect(event.target.checked); setMessage(""); }} />パスワードで保護する（任意）</label>}
        {protect && !locked ? <>
          <BackupPasswordInput inputRef={password} creating busy={busy} onSubmit={encrypt} onInput={() => setMessage("")} />
        </> : <>
        {share ? <p>次の画面で「“ファイル”に保存」を選んでください。</p> : ios ? <p>次の画面で「ダウンロード」を選んでください。内容が表示された場合は「共有」→「“ファイル”に保存」を選びます。</p> : <p>次のボタンで保存します。保存先は通常「ダウンロード」フォルダです。</p>}
        <p className="backup-small">比較メモも含まれます。自分だけが開ける場所に保存してください。暗号化した控えや中学の評定を含む控えはVer.1.08以降で復元できます。</p>
        <p className="backup-filename">{file.name}</p>
        <p className="backup-small">添付ファイルは別に保管してください。SHINROMiiからサーバーへの送信は行いません。</p>
        <button type="button" className="action-button primary" disabled={busy} onClick={() => void deliver(share)}>{busy ? "保存画面を開いています…" : "バックアップを保存する"}</button>
        {share && <button type="button" className="action-button" disabled={busy} onClick={() => void deliver(false)}>通常のダウンロードで保存</button>}
        </>}
      </> : pending ? <>
        <p className="backup-filename">{pending.name}</p>
        <p>作成日時：{displayDate(pending.createdAt)}</p>
        <p>{pending.storage.meta?.isSample ? "サンプルのバックアップ" : "通常のバックアップ"}</p>
        <ul><li>成績：{pending.storage.gradeRecords.length}件</li><li>資格・検定：{pending.storage.qualifications.length}件</li><li>学校候補：{pending.storage.universityCandidates.length}件</li><li>比較メモ：{pending.storage.schoolComparisons?.length ?? 0}件</li><li>OC：{pending.storage.openCampusEvents.length}件</li><li>相談メモ：{pending.storage.aiNotes.length}件</li></ul>
        <p className="backup-warning">{isDemoMode() ? "現在のデモデータ" : "現在のデータ"}を、このバックアップの内容で置き換えます。追加・結合ではありません。今の内容を残す場合は、キャンセルして先にバックアップを保存してください。</p>
        <button type="button" className="action-button primary" disabled={busy || preview} onClick={() => void restore()}>{busy ? "復元中…" : "復元する"}</button>
      </> : null}
      {message && <p role="status" className="info-strip">{message}</p>}
      <button type="button" className="action-button" disabled={busy} onClick={close}>{panel === "restore" ? "キャンセル" : "閉じる"}</button>
    </dialog>}
  </div>;
}
