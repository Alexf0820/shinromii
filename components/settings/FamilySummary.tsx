"use client";

import { useState } from "react";
import { canShareBackupFile, downloadBackupFile, shareBackupFile } from "@/lib/backup-delivery";
import { checkNotebookReadable, readShinromiiStorageSnapshot, type ShinromiiStorage } from "@/lib/shinromii-storage";
import { familySummary, sections, type Section } from "@/lib/family-summary";
import { localDate } from "@/lib/local-date";

export function FamilySummary() {
  const [source, setSource] = useState<ShinromiiStorage>();
  const [selection, select] = useState<Section[]>([]);
  const [message, setMessage] = useState("");
  const text = source && familySummary(source, selection);
  const file = text ? new File([text], "SHINROMii-family-" + localDate() + ".txt", {type:"text/plain"}) : null;
  function open() {
    try {
      checkNotebookReadable();
      setSource(readShinromiiStorageSnapshot());
      select([]);
      setMessage("");
    } catch { setMessage("ノートを確認できませんでした。"); }
  }
  async function deliver(share: boolean) {
    if (!file) return;
    try {
      if (share) {
        const result = await shareBackupFile(file);
        setMessage(result === "cancelled" ? "共有をキャンセルしました。" : "共有画面を閉じました。送信先をご確認ください。");
      } else {
        downloadBackupFile(file);
        setMessage("ブラウザに渡しました。保存先をご確認ください。");
      }
    } catch { setMessage("共有できませんでした。ファイルとして保存してみてください。"); }
  }
  return <section className="panel settings-card-block privacy-tools">
    <h2 className="settings-card-title">家族に見せる項目を選ぶ</h2>
    <p className="settings-copy">必要な部分だけを読み物として渡せます。受け取った人のノートは変わりません。</p>
    {!source ? <button type="button" className="action-button primary" onClick={open}>共有用のまとめを作る</button> : <>
      <fieldset><legend>含める内容</legend>
        {(Object.keys(sections) as Section[]).map(key => <label key={key} className="safe-check">
          <input type="checkbox" checked={selection.includes(key)} onChange={event => {
            select(event.target.checked ? [...selection,key] : selection.filter(k => k !== key));
            setMessage("");
          }} />{sections[key]}</label>)}
      </fieldset>
      {text ? <>
        <h3>ファイルの内容</h3>
        <pre className="summary-preview">{text}</pre>
        <p className="backup-warning">この内容をそのまま読めるテキストにします。個人情報と渡す相手を確認してください。復元には使えません。</p>
        {file && canShareBackupFile(file) && <button type="button" className="action-button primary" onClick={() => void deliver(true)}>この内容を共有</button>}
        <button type="button" className="action-button" onClick={() => void deliver(false)}>テキストで保存</button>
      </> : <p className="settings-copy">{selection.length ? "選んだ項目に記録はありません。" : "選んだ内容をここに表示します。"}</p>}
      <button type="button" className="card-action" onClick={() => {setSource(undefined); setMessage("");}}>閉じる</button>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
