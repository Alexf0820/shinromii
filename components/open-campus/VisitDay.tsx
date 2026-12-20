"use client";

import { useEffect, useRef, useState } from "react";
import { UiIcon } from "@/components/UiIcon";
import type { OpenCampusEvent, VisitQuestion } from "@/data/mockData";
import { openNotebook } from "@/lib/notebook-navigation";
import { saveProblem } from "@/lib/notebook-writes";
import { lookForLabel } from "@/lib/oc-record";
import { safeExternalUrl } from "@/lib/safe-external-url";
import { questionKey, questionsForVisit } from "@/lib/school-links";
import { readShinromiiStorageSnapshot } from "@/lib/shinromii-storage";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { writeVisitQuestions } from "@/lib/visit-notebook";
import styles from "./VisitDay.module.css";

type Role = VisitQuestion["role"];
const roles = ["student", "guardian"] as const;
const labels = { student: "本人", guardian: "保護者" };
const examples = {
  student: ["実習は週に何回ありますか？", "放課後も使える自習室はありますか？"],
  guardian: ["教材や実習にかかる費用は？", "帰りのバスは何時までありますか？"],
};

function emptyQuestion(role: Role, question: string): VisitQuestion {
  return { role, question: question.trim(), checked: false, answer: "" };
}

export function VisitDay({ event, initialRole, onClose }: {
  event: OpenCampusEvent;
  initialRole?: Role;
  onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  }, []);
  const [data] = useState(readShinromiiStorageSnapshot);
  const [{ rows, fromComparison, pairs }] = useState(() => questionsForVisit(event, data));
  const [original, setOriginal] = useState(event);
  const [baseline, setBaseline] = useState(rows);
  const [draft, setDraft] = useState(rows);
  const [fields, setFields] = useState({ student: "", guardian: "" });
  const [role, setRole] = useState<Role>(initialRole ?? (rows.length && rows.every(row => row.role === "guardian") ? "guardian" : "student"));
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const visible = draft.filter(row => row.role === role);
  const checked = visible.filter(row => row.checked).length;
  const lookup = new Map(data.universityCandidates.map(item => [item.id, item.university]));
  const dirty = roles.some(person => fields[person].trim()) || JSON.stringify(draft) !== JSON.stringify(baseline);
  useUnsavedWarning(dirty);

  function leave(action: () => void) {
    if (!writing.current && (!dirty || window.confirm("保存していない変更を破棄して移動しますか？"))) action();
  }

  function update(next: VisitQuestion[]) {
    setError("");
    setMessage("");
    setDraft(next);
  }

  function change(row: VisitQuestion, changes: Partial<VisitQuestion>) {
    update(draft.map(item => item === row ? { ...row, ...changes } : item));
  }

  function add(text: string) {
    const row = emptyQuestion(role, text);
    if (!row.question) return;
    if (visible.some(item => item.question === row.question)) {
      setError("同じ質問がすでにあります。");
      return;
    }
    update([...draft, row]);
    setFields({ ...fields, [role]: "" });
  }

  async function save() {
    if (!dirty || writing.current) return;
    const next = draft.slice();
    for (const person of roles) {
      if (!fields[person].trim()) continue;
      const row = emptyQuestion(person, fields[person]);
      if (next.some(q => questionKey(q) === questionKey(row))) {
        setRole(person);
        setError("同じ質問がすでにあります。追加欄を確認してください。");
        return;
      }
      next.push(row);
    }
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      // Unanswered prompts still belong to the comparison. Keep a snapshot
      // with the visit only once someone checks one off or records an answer.
      const keep = next.filter(q => !fromComparison.has(questionKey(q)) || q.checked || q.answer.trim());
      setOriginal(await writeVisitQuestions(original, keep));
      setFields({ student: "", guardian: "" });
      setDraft(next);
      setBaseline(next);
      setMessage("この端末に保存しました。");
    } catch (e) {
      setError(saveProblem(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <section ref={panel} tabIndex={-1} className={styles.day} aria-label="見学の当日モード">
      <header>
        <button onClick={() => leave(onClose)}>‹ 見学の詳細へ</button>
        <span><UiIcon name="campus" />当日モード</span>
      </header>
      <section className={styles.ticket}>
        <p>{event.eventName} ・ {event.status}</p>
        <h2>{event.university}</h2>
        {event.facultyDepartment && <p>{event.facultyDepartment}</p>}
        <strong><UiIcon name="calendar" />{event.eventDate?.replaceAll("-", "/") || "日程未定"}
          {event.startTime && " " + event.startTime}{event.endTime && "〜" + event.endTime}</strong>
        {event.meetingPlace && <p>集合　{event.meetingPlace}</p>}
        {event.accessMemo && <p>{event.accessMemo}</p>}
        {event.dayMemo && <p>{event.dayMemo}</p>}
        {event.links.map(link => {
          const url = safeExternalUrl(link.url);
          return url && <a key={link.id} href={url} target="_blank" rel="noopener noreferrer"><UiIcon name="link" />{link.label} ↗</a>;
        })}
        {!!event.lookFor?.length && <p>見たいこと　{event.lookFor.map(key =>
          key === "other" && event.lookForOther ? event.lookForOther : lookForLabel(key)).join("・")}</p>}
      </section>
      <div className={styles.progress}>
        <h3>今日、聞きたいこと</h3>
        <span aria-live="polite">確認済み {checked} / {visible.length}</span>
      </div>
      <div className={styles.roles} role="group" aria-label="質問する人">
        {roles.map(person => (
          <button key={person} aria-pressed={role === person} onClick={() => setRole(person)}>
            {labels[person]}（{draft.filter(q => q.role === person).length}）
          </button>
        ))}
      </div>
      {visible.map(row => {
        const key = questionKey(row);
        const linked = fromComparison.has(key);
        return (
          <section key={key} className={styles.question} data-checked={row.checked}>
            <label>
              <input type="checkbox" checked={row.checked} disabled={busy}
                onChange={e => change(row, { checked: e.target.checked })} />
              <strong>{row.question}</strong>
            </label>
            <textarea rows={2} disabled={busy} autoComplete="off" spellCheck={false}
              aria-label={labels[role] + "の回答メモ " + row.question} placeholder="聞いた答えや気づいたこと"
              value={row.answer} onChange={e => change(row, { answer: e.target.value })} />
            <footer>
              <small>{linked ? "比較メモから" : "この見学の質問"}</small>
              {(!linked || row.checked || row.answer) && (
                <button disabled={busy} onClick={() => {
                  if (!window.confirm(linked ? "チェックと回答を消しますか？元の質問は比較メモに残ります。" : "この質問と回答を削除しますか？")) return;
                  if (linked) change(row, { answer: "", checked: false });
                  else update(draft.filter(item => item !== row));
                }}>{linked ? "回答を消す" : "質問を削除"}</button>
              )}
            </footer>
          </section>
        );
      })}
      <form className={styles.add} onSubmit={e => { e.preventDefault(); add(fields[role]); }}>
        <label htmlFor="day-question">{labels[role]}の質問を追加</label>
        <div>
          <input id="day-question" autoComplete="off" value={fields[role]} disabled={busy}
            placeholder="聞きたいことを入力" onChange={e => {
              setFields({ ...fields, [role]: e.target.value });
              setError("");
              setMessage("");
            }} />
          <button disabled={busy || !fields[role].trim()}>追加</button>
        </div>
        {!visible.length && !fields[role].trim() && examples[role].map(text => (
          <button key={text} disabled={busy} type="button" onClick={() => add(text)}><UiIcon name="plus" />{text}</button>
        ))}
      </form>
      <div className={styles.save} data-active={dirty}>
        <button disabled={!dirty || busy} onClick={save}>
          <UiIcon name="check" />{busy ? "保存中…" : "質問と回答を保存"}
        </button>
        {error ? <p role="alert">{error}</p> : <p role="status">{dirty ? "本人・保護者の変更を一緒に保存します。" : message}</p>}
      </div>
      {pairs.map(({ left, right }) => (
        <button className={styles.return} key={JSON.stringify([left.candidateId, right.candidateId])}
          onClick={() => leave(() => openNotebook({ kind: "compare", role, leftId: left.candidateId, rightId: right.candidateId }))}>
          <UiIcon name="university" /><span>{lookup.get(left.candidateId)} と {lookup.get(right.candidateId)}<br />比較メモを見る</span><UiIcon name="chevron-right" />
        </button>
      ))}
      <p className={styles.help}>回答はこの見学に保存され、学校・学部が一致する比較メモと印刷にも表示されます。比較メモを削除しても、見学の記録は残ります。</p>
    </section>
  );
}
