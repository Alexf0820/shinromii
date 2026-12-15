"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { reviewRows, withoutSelected } from "@/lib/notebook-care";
import { assertUnchanged, tryWrite } from "@/lib/notebook-writes";
import { notebookRevision, readShinromiiStorageSnapshot, saveShinromiiStorage, STORAGE_UPDATED_EVENT } from "@/lib/shinromii-storage";
import { isDemoMode } from "@/lib/shinromii-demo-mode";

export function NotebookCare({onChanged}: {onChanged: () => Promise<void>}) {
  const [rows, setRows] = useState<ReturnType<typeof reviewRows>>([]);
  const [revision, setRevision] = useState<string | null>(null);
  const [selected, select] = useState<string[]>([]);
  const [backedUp, setBackedUp] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    function refresh() {
      select([]);
      setBackedUp(false);
      if (isDemoMode()) return;
      try {
        setRevision(notebookRevision());
        setRows(reviewRows(readShinromiiStorageSnapshot()));
      } catch { setRows([]); }
    }
    refresh();
    window.addEventListener(STORAGE_UPDATED_EVENT, refresh);
    return () => window.removeEventListener(STORAGE_UPDATED_EVENT, refresh);
  }, []);

  async function remove() {
    if (!backedUp || !selected.length || !window.confirm("選んだ" + selected.length + "件を削除しますか？　編集した内容も消えます。")) return;
    if (await tryWrite(current => {
      assertUnchanged(revision, notebookRevision());
      saveShinromiiStorage(withoutSelected(current, selected));
    })) {
      setMessage("選んだ記録だけを削除しました。次の保存までは上の履歴から戻せます。");
      await onChanged();
    }
  }

  return <section id="review" className="panel settings-card-block privacy-tools">
    {rows.length > 0 && <>
      <h2 className="settings-card-title">以前の見本かもしれない記録</h2>
      <p className="settings-copy">見本と同じ識別番号でも、ご自身の記録の可能性があります。自動では消えません。先にバックアップし、不要なものだけ選んでください。比較メモがある学校は候補画面で、添付や評価がある見学は学校見学の画面で確認してください。</p>
      <details><summary>候補を確認（{rows.length}件）</summary>
        {rows.map(row => <label key={row.id} className="safe-check">
          <input type="checkbox" disabled={row.linked} checked={selected.includes(row.id)}
            onChange={event => select(event.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} />
          {row.label}{row.linked ? "（関連する記録あり）" : ""}</label>)}
        <label className="safe-check"><input type="checkbox" checked={backedUp} onChange={event => setBackedUp(event.target.checked)} />バックアップを手元に残しました</label>
        <button type="button" className="action-button" disabled={!selected.length || !backedUp} onClick={() => void remove()}>選んだ{selected.length}件を削除</button>
      </details>
    </>}
    {message && <p role="status">{message}</p>}
    <h2 className="settings-card-title">共用端末・機種変更のとき</h2>
    <p className="settings-copy">同じブラウザの利用者は記録を読めます。個人用の端末か別のブラウザプロフィールで使いましょう。</p>
    <details><summary>古い端末から消す手順</summary>
      <ol className="settings-copy">
        <li>新しい端末で復元を確認し、写真やPDFは別に移します。</li>
        <li>このサイトのタブを閉じ、ブラウザの設定でSHINROMiiのサイトデータを削除します。ノート・履歴・添付も消え、取り消せません。</li>
        <li>ホーム画面版や別のブラウザも使った場合はそれぞれ確認します。「ファイル」やダウンロード先の控え、不要な共有ファイルも別に削除してください。</li>
      </ol>
    </details>
    <Link className="action-button" href="/settings/family">家族に見せる項目を選ぶ</Link>
  </section>;
}
