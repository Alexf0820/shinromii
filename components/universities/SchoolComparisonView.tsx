"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { candidateForVisit } from "@/lib/school-links";
import { openNotebook } from "@/lib/notebook-navigation";
import type { OpenCampusEvent, UniversityCandidate } from "@/data/mockData";
import { HighSchoolSearchPanel } from "@/components/universities/HighSchoolSearchPanel";
import { UniversitySearchPanel } from "@/components/universities/UniversitySearchPanel";
import { UiIcon } from "@/components/UiIcon";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { saveProblem } from "@/lib/notebook-writes";
import { comparisonFacts, programName } from "@/lib/comparison-facts";
import { writeComparison } from "@/lib/comparison-notebook";
import { markComparisonVisit } from "@/lib/comparison-visit";
import {
  canCompare, findComparison, hasNotes, orientComparison, type SchoolComparison,
} from "@/lib/school-comparison";
import "./comparison.css";

type Candidate = UniversityCandidate;
type Props = {
  candidates: Candidate[];
  comparisons: SchoolComparison[];
  onSelect: (ids: string[] | null) => void;
};

function candidateLabel(school: Candidate) {
  return [school.university, programName(school)].filter(Boolean).join("・");
}

function Example({ high }: { high: boolean }) {
  const kind = high ? "高校" : "大学";
  return (
    <div className="compare-example">
      <strong>見学会で何を聞く？ <small>架空の例</small></strong>
      <div className="compare-columns">
        <div><b>青葉{kind} · 電車で35分</b><p>朝の実習は何時から？</p></div>
        <div><b>港{kind} · バスで50分</b><p>実習の後もバスで帰れる？</p></div>
      </div>
    </div>
  );
}

export function ComparisonEntry({ candidates, comparisons, onSelect, high }: Props & { high: boolean }) {
  const schools = new Map(candidates.map(c => [c.id, c]));
  const saved = comparisons.filter(pair => schools.has(pair.left.candidateId) && schools.has(pair.right.candidateId));
  return (
    <section className="compare-card compare-intro" aria-labelledby="compare-entry-title">
      <div className="compare-heading">
        <h2 id="compare-entry-title">親子の比較メモ</h2>
        <button className="compare-primary" onClick={() => onSelect(candidates.length === 1 ? [candidates[0].id] : [])}>
          2校を比べる <UiIcon name="chevron-right" />
        </button>
      </div>
      {saved.length === 0 ? <Example high={high} /> : (
        <div className="compare-choices">
          {saved.map(({ left, right }) => (
            <button key={JSON.stringify([left.candidateId, right.candidateId])}
              onClick={() => onSelect([left.candidateId, right.candidateId])}>
              <span><small>保存したメモを開く</small>
                {candidateLabel(schools.get(left.candidateId)!)} と {candidateLabel(schools.get(right.candidateId)!)}
              </span>
              <UiIcon name="chevron-right" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

type ViewProps = Props & {
  ids: string[];
  answerRole?: keyof typeof roles;
  events: OpenCampusEvent[];
  high: boolean;
  onRegister: (candidate: Candidate) => Promise<boolean>;
  onSaved: (pairs: SchoolComparison[]) => void;
};

export function SchoolComparisonView(props: ViewProps) {
  const { candidates, comparisons, ids, high, onSelect, onRegister, onSaved } = props;
  const left = candidates.find(c => c.id === ids[0]);
  const right = candidates.find(c => c.id === ids[1]);
  const [search, setSearch] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const complete = !!left && !!right && canCompare(left, right);
  const choices = candidates.filter(c => left ? canCompare(left, c) : c.university.trim());
  const step = left ? "2校目" : "1校目";

  useEffect(() => {
    if (props.answerRole && complete) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, [ids, props.answerRole, complete]);

  function choose(item: Candidate) {
    setSearch(false);
    onSelect(left ? [left.id, item.id] : [item.id]);
  }

  async function add(item: Candidate) {
    if (left && !canCompare(left, item)) {
      window.alert("1校目と同じ学校です。学部や学科が違っても、別の学校を選んでください。");
      return false;
    }
    if (!await onRegister(item)) return false;
    choose(item);
    return true;
  }

  return (
    <section className="compare-view">
      <div className="compare-heading">
        <h2 tabIndex={-1} ref={heading}>親子の比較メモ</h2>
        {!complete && <button className="compare-link" onClick={() => onSelect(null)}>候補一覧に戻る</button>}
      </div>
      {complete ? (
        <ComparisonEditor key={JSON.stringify(ids)} schools={[left, right]}
          events={props.events} candidates={candidates} answerRole={props.answerRole}
          saved={findComparison(comparisons, left.id, right.id)} onSelect={onSelect} onSaved={onSaved} />
      ) : (
        <>
          {left ? (
            <div className="compare-card compare-heading">
              <div><small>1校目</small><strong>{candidateLabel(left)}</strong></div>
              <button className="compare-link" onClick={() => { setSearch(false); onSelect([]); }}>選び直す</button>
            </div>
          ) : <Example high={high} />}
          <div className="compare-card compare-picker">
            <h3>{step}の{high ? "高校" : "大学"}を選ぶ</h3>
            {left && <p>同じ学校の別の学部・学科や課程は選べません。</p>}
            {!search && choices.length > 0 && (
              <div className="compare-choices">
                {choices.map(item => (
                  <button key={item.id} onClick={() => choose(item)}>
                    <span>{item.university}<small>{programName(item) || "未選択"}</small></span>
                    <UiIcon name="chevron-right" />
                  </button>
                ))}
              </div>
            )}
            {!search && choices.length > 0 && (
              <button className="action-button" onClick={() => setSearch(true)}>検索して候補に追加</button>
            )}
            {!choices.length && <p>{left ? "別の学校を候補に追加すると比較できます。" : "学校を検索して、候補に追加しましょう。"}</p>}
          </div>
          {(search || !choices.length) && (high
            ? <HighSchoolSearchPanel onRegister={add} onCancel={() => choices.length ? setSearch(false) : onSelect(null)} />
            : <UniversitySearchPanel onRegister={add} onCancel={() => choices.length ? setSearch(false) : onSelect(null)} />)}
        </>
      )}
    </section>
  );
}

const roles = { student: "本人", guardian: "保護者" } as const;
const topics = [
  { key: "commute", label: "通学", hint: "家からの時間、乗り換え、帰りの最終バス" },
  { key: "learning", label: "学びたい内容", hint: "受けたい授業や実習、使ってみたい設備" },
  { key: "questions", label: "見学で聞くこと", hint: "1行に1つずつ書いて保存すると、当日モードでチェックできます。" },
] as const;
const sides = ["left", "right"] as const;
const people = ["student", "guardian"] as const;

function SchoolFacts({ schools }: { schools: [Candidate, Candidate] }) {
  const [a, b] = schools.map(comparisonFacts);
  const different = a.year && b.year && a.year !== b.year;
  return (
    <section className="compare-card compare-facts" aria-label="登録時の学校情報">
      <div className="compare-columns">
        {schools.map(school => (
          <div key={school.id}>
            <h3>{school.university}</h3>
            <p>{programName(school) || "学部・学科未選択"}</p>
          </div>
        ))}
      </div>
      <dl>
        <div className="compare-columns">
          <dt>募集年度</dt>
          {[a, b].map((fact, i) => <dd key={i}>{fact.admission ? fact.year + "年度" : "未確認"}</dd>)}
        </div>
        <div className="compare-columns">
          <dt>公式資料と資料年度</dt>
          {[a, b].map((fact, i) => <dd key={i}>
            {fact.url ? <a href={fact.url} target="_blank" rel="noopener noreferrer">{fact.title} ↗</a> : fact.title}
            {fact.year && <span>{fact.year}年度</span>}
          </dd>)}
        </div>
        <div className="compare-columns">
          <dt>資料の確認日</dt>
          {[a, b].map((fact, i) => <dd key={i}>{fact.checkedAt?.replaceAll("-", "/") || "未確認"}</dd>)}
        </div>
      </dl>
      {different && <p className="compare-warning">資料の年度が異なります。志望年度の募集要項をそれぞれ確認しましょう。</p>}
      {(!a.admission || !b.admission) && <p className="compare-help">名簿や学部の資料だけでは募集年度は分かりません。未確認の項目は各校の募集要項で確認してください。</p>}
    </section>
  );
}

function VisitResults({ events, person }: { events: OpenCampusEvent[]; person: keyof typeof roles }) {
  return events.map(event => {
    const rows = event.visitQuestions?.filter(q => q.role === person);
    if (!rows?.length) return null;
    return (
      <div key={event.id} className="compare-result">
        <small>{event.eventDate?.replaceAll("-", "/") || "日程未定"}　{event.eventName}</small>
        {rows.map(q => (
          <div key={q.question}>
            <b>{q.checked ? "✓ " : "□ "}{q.question}</b>
            <p>{q.answer || (q.checked ? "確認済み" : "未記入")}</p>
          </div>
        ))}
      </div>
    );
  });
}

function ComparisonEditor({ schools, saved, onSelect, onSaved, events, candidates, answerRole }: {
  answerRole?: keyof typeof roles;
  events: OpenCampusEvent[];
  candidates: Candidate[];
  schools: [Candidate, Candidate];
  saved?: SchoolComparison;
  onSelect: Props["onSelect"];
  onSaved: ViewProps["onSaved"];
}) {
  const [left, right] = schools;
  const visits = useMemo(() => {
    const grouped: [OpenCampusEvent[], OpenCampusEvent[]] = [[], []];
    for (const event of events) {
      const id = candidateForVisit(event, candidates)?.id;
      if (id === left.id) grouped[0].push(event);
      if (id === right.id) grouped[1].push(event);
    }
    return grouped.map(list => list.sort((a, b) => b.eventDate.localeCompare(a.eventDate)));
  }, [events, candidates, left.id, right.id]);
  const original = orientComparison(saved, left.id, right.id);
  const [draft, setDraft] = useState(original);
  const [role, setRole] = useState<keyof typeof roles>(answerRole ?? "student");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(saved ? "保存したメモを開きました。" : "");
  const [error, setError] = useState("");
  const dirty = JSON.stringify(original) !== JSON.stringify(draft);
  const empty = !hasNotes(draft);
  const canSave = dirty && !empty;
  const questionsPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!answerRole) return;
    questionsPanel.current?.focus({ preventScroll: true });
    questionsPanel.current?.scrollIntoView({ block: "start" });
  }, [answerRole]);
  const openedSaved = useRef(!!saved);
  const writing = useRef(false);

  useEffect(() => {
    markComparisonVisit("start");
    if (openedSaved.current) markComparisonVisit("reopen");
  }, []);

  useUnsavedWarning(dirty);

  function leave(ids: string[] | null) {
    if (writing.current) return;
    if (!dirty || window.confirm("保存していない変更を破棄しますか？")) onSelect(ids);
  }

  async function persist(remove: boolean) {
    if (writing.current || (!remove && !canSave)) return;
    if (remove && (!saved || !window.confirm("この2校の本人・保護者の比較メモを削除しますか？学校候補と見学の記録は残ります。"))) return;
    writing.current = true;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const pairs = await writeComparison(left, right, saved, remove ? null : draft);
      onSaved(pairs);
      if (remove) {
        setDraft(orientComparison(undefined, left.id, right.id));
        setMessage("比較メモを削除しました。");
      } else {
        markComparisonVisit("save");
        if (saved) markComparisonVisit("edit");
        setMessage("この端末に保存しました。");
      }
    } catch (e) {
      setError(saveProblem(e));
    } finally {
      setBusy(false);
      writing.current = false;
    }
  }

  const recorded = visits.some(list => list.some(event => event.visitQuestions?.length));
  const results = (
    <section className="compare-visits">
      <h3>見学で聞いたこと ・ {roles[role]}</h3>
      <p className="compare-help">当日モードで残した回答がここに表示されます。</p>
      <div className="compare-columns">
        {schools.map((school, i) => (
          <div key={school.id}>
            <strong>{school.university}</strong>
            <VisitResults events={visits[i]} person={role} />
            {visits[i].filter(event => event.status !== "不参加").map(event => (
              <button key={event.id} disabled={dirty || busy} onClick={() =>
                openNotebook({ kind: "visit-day", eventId: event.id, role })}>
                <small>{event.eventDate?.replaceAll("-", "/") || "日程未定"}　{event.status}</small>
                当日モードへ
              </button>
            ))}
            {!visits[i].some(event => event.status === "検討中" || event.status === "予約済み") && (
              <button disabled={dirty || busy} onClick={() =>
                openNotebook({ kind: "visit-new", candidateId: school.id })}>見学予定を追加</button>
            )}
          </div>
        ))}
      </div>
      {dirty && <p className="compare-help">見学の画面に移る前に、メモを保存してください。</p>}
    </section>
  );

  return (
    <>
      <div className="compare-toolbar">
        <button className="compare-link" disabled={busy} onClick={() => leave(null)}>‹ 候補一覧に戻る</button>
        <button className="action-button" onClick={() => window.print()}>2人分を印刷</button>
      </div>
      <SchoolFacts schools={schools} />
      <div className="compare-columns compare-reselect">
        <button disabled={busy} onClick={() => leave([right.id])}>1校目を外す</button>
        <button disabled={busy} onClick={() => leave([left.id])}>2校目を外す</button>
      </div>
      <section className="compare-card compare-notes">
        <div ref={questionsPanel} tabIndex={-1} className="compare-roles" role="group" aria-label="書く人を選ぶ">
          {people.map(person => (
            <button key={person} aria-pressed={role === person} onClick={() => setRole(person)}>
              {roles[person]}のメモ
            </button>
          ))}
        </div>
        {recorded && results}
        <div className="compare-columns compare-names">
          {schools.map(c => <strong key={c.id}>{c.university}</strong>)}
        </div>
        {topics.map(({ key, label, hint }) => (
          <div key={key} className="compare-topic">
            <h3>{label}</h3>
            <p>{hint}</p>
            <div className="compare-columns">
              {sides.map((side, index) => (
                <textarea key={side + role} rows={3} disabled={busy}
                  autoComplete="off" spellCheck={false}
                  aria-label={schools[index].university + " " + roles[role] + " " + label}
                  value={draft[side][role][key]}
                  onChange={event => {
                    const value = event.target.value;
                    setDraft(current => ({
                      ...current,
                      [side]: { ...current[side], [role]: { ...current[side][role], [key]: value } },
                    }));
                    setMessage("");
                    setError("");
                  }}
                />
              ))}
            </div>
          </div>
        ))}
        <div className="compare-actions">
          <button className="compare-primary" disabled={busy || !canSave} onClick={() => persist(false)}>
            {busy ? "処理中…" : "2人分のメモを保存"}
          </button>
          <p role="status">{message || (dirty && !error
            ? empty && saved ? "すべて消すには「比較メモを削除」を選んでください。"
              : empty ? "メモを1つ以上入力してください。" : "未保存の変更があります。"
            : "")}</p>
          {error && <p role="alert" className="compare-warning">{error}</p>}
          <p className="compare-help">このブラウザに保存します。学校を選び直してもメモは残ります。共有URLや家族用のまとめには含まれません。控えファイルには含まれます。</p>
          {!recorded && results}
          {saved && !dirty && <button className="compare-link" disabled={busy} onClick={() => leave(null)}>候補一覧に戻る</button>}
          {saved && <button className="action-button danger" disabled={busy} onClick={() => persist(true)}>比較メモを削除</button>}
        </div>
      </section>
      <div className="compare-print">
        {people.map(person => (
          <section key={person}>
            <h3>{roles[person]}のメモ</h3>
            {topics.map(({ label, key }) => (
              <div key={key} className="compare-print-row">
                <strong>{label}</strong>
                <div className="compare-columns">
                  {sides.map((side, i) => <div key={side}>
                    <b>{schools[i].university}</b><p>{draft[side][person][key]}</p>
                  </div>)}
                </div>
              </div>
            ))}
            {visits.some(list => list.some(e => e.visitQuestions?.some(q => q.role === person))) && (
              <div className="compare-print-row">
                <strong>見学で聞いたこと</strong>
                <div className="compare-columns">
                  {schools.map((school, i) => (
                    <div key={school.id}><b>{school.university}</b><VisitResults events={visits[i]} person={person} /></div>
                  ))}
                </div>
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
