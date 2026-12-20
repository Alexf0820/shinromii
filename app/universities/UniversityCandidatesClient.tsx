"use client";

import { assertUnchanged, tryWrite, NotebookConflict } from "@/lib/notebook-writes";
import { localDate } from "@/lib/local-date";
import { safeExternalUrl } from "@/lib/safe-external-url";

import { highSchoolMaster, programLabel, programsForSchool, programSources } from "@/lib/high-school-master";
import { ComparisonEntry, SchoolComparisonView } from "@/components/universities/SchoolComparisonView";
import { canCompare, findComparison, includesCandidate, type SchoolComparison } from "@/lib/school-comparison";
import { comparisonFacts, programName } from "@/lib/comparison-facts";
import { openNotebook, useNotebookIntent } from "@/lib/notebook-navigation";
import { notesForCandidate, schoolKey, visitsForCandidate } from "@/lib/school-links";
import { HighSchoolSearchPanel } from "@/components/universities/HighSchoolSearchPanel";

import { useEffect, useMemo, useRef, useState } from "react";
import { CardActionBar } from "@/components/CardActionBar";
import { SectionHeader } from "@/components/SectionHeader";
import { ScoreSelector } from "@/components/ScoreSelector";
import { UiIcon } from "@/components/UiIcon";
import { UniversitySearchPanel } from "@/components/universities/UniversitySearchPanel";
import type { UniversityCandidate, VisitQuestion } from "@/data/mockData";
import { createShinromiiId } from "@/lib/shinromii-id";
import { isSameUniversityFaculty, normalizeUniversityCandidate } from "@/lib/university-candidate";
import {
  findUniversityMasterById,
  universitySource,
  type UniversityMaster,
} from "@/lib/university-master";
import {
  loadShinromiiStorage,
  loadUniversitySortOrder,
  saveShinromiiStorage,
  saveUniversityCandidates,
  saveUniversitySortOrder,
} from "@/lib/shinromii-storage";
import type { ShinromiiStorage, UniversitySortOrder } from "@/lib/shinromii-storage";
import styles from "./school-cards.module.css";

type RelatedRecords = Pick<ShinromiiStorage, "openCampusEvents" | "campusEvaluations" | "aiNotes">;

function relatedRecords({ openCampusEvents, campusEvaluations, aiNotes }: ShinromiiStorage): RelatedRecords {
  return { openCampusEvents, campusEvaluations, aiNotes };
}

const evaluationOptions = ["かなり高い", "高い", "検討中", "低い"] as const;

type CandidateFormState = {
  university: string;
  faculty: string;
  department: string;
  studySchedule?: string;
  url: string;
  interest: number | null;
  studentScore: UniversityCandidate["studentScore"];
  familyScore: UniversityCandidate["familyScore"];
  studentView: string;
  familyView: string;
  reason: string;
  futureNote: string;
  universityMasterId?: string;
  facultyMasterId?: string;
  masterCheckedAt?: string;
  masterAcademicYear?: string;
};

type CreateStep = "search" | "faculties" | "form";

function createCandidateId() {
  return createShinromiiId("candidate");
}

function todayString() {
  return localDate();
}

function createEmptyForm(): CandidateFormState {
  return {
    university: "",
    faculty: "",
    department: "",
    url: "",
    interest: 3,
    studentScore: "検討中",
    familyScore: "検討中",
    studentView: "",
    familyView: "",
    reason: "",
    futureNote: "",
  };
}

function formFromCandidate(candidate: UniversityCandidate): CandidateFormState {
  return {
    university: candidate.university,
    faculty: candidate.faculty,
    department: candidate.department,
    studySchedule: candidate.studySchedule,
    url: candidate.url,
    interest: candidate.interest,
    studentScore: candidate.studentScore,
    familyScore: candidate.familyScore,
    studentView: candidate.studentView,
    familyView: candidate.familyView,
    reason: candidate.reason,
    futureNote: candidate.futureNote,
    universityMasterId: candidate.universityMasterId,
    facultyMasterId: candidate.facultyMasterId,
    masterCheckedAt: candidate.masterCheckedAt,
    masterAcademicYear: candidate.masterAcademicYear,
  };
}

/** Copy forms are keyed apart from edit forms so both can share editRefs. */
function copyEditorKey(candidateId: string) {
  return `copy-${candidateId}`;
}

function renderStars(score: number) {
  return (
    <span className="stars" aria-label={`気になる度 ${score} / 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <span key={value} className={value <= score ? "" : "star-muted"}>
          ★
        </span>
      ))}
    </span>
  );
}

function LinkedRecords({ candidate, records }: { candidate: UniversityCandidate; records: RelatedRecords }) {
  const visits = visitsForCandidate(candidate, records.openCampusEvents);
  const notes = notesForCandidate(candidate, records.aiNotes);
  if (!visits.length && !notes.length) return null;

  return (
    <div className={styles.history}>
      {visits.length > 0 && (
        <details className={styles.fold} open={visits.length <= 2}>
          <summary>見学の予定・履歴と評価（{visits.length}件）</summary>
          {visits.map(event => {
            const count = records.campusEvaluations[event.id]?.length ?? 0;
            return (
              <div key={event.id} className={styles.record}>
                <button type="button" onClick={() => openNotebook({ kind: "visit-detail", eventId: event.id })}>
                  <span>
                    <small>{event.eventDate || "日程未定"} · {event.status} · {count ? `評価${count}件` : "評価なし"}</small>
                    {event.eventName || event.eventType || "見学の詳細"}
                  </span>
                  <UiIcon name="chevron-right" />
                </button>
                {event.status === "参加済み" && !count && (
                  <button type="button" className={styles.day} onClick={() => openNotebook({ kind: "visit-review", eventId: event.id })}>
                    評価する
                  </button>
                )}
                {(event.status === "予約済み" || event.status === "検討中") && (
                  <button type="button" className={styles.day} onClick={() => openNotebook({ kind: "visit-day", eventId: event.id })}>
                    当日モード
                  </button>
                )}
              </div>
            );
          })}
        </details>
      )}
      {notes.length > 0 && (
        <details className={styles.fold} open={notes.length <= 2}>
          <summary>相談メモ（{notes.length}件）</summary>
          {notes.map(note => (
            <div className={styles.record} key={note.id}>
              <button type="button" onClick={() => openNotebook({ kind: "note-detail", noteId: note.id })}>
                <span>
                  <small>{note.consultedAt}</small>
                  {note.title || "相談メモの詳細"}
                </span>
                <UiIcon name="chevron-right" />
              </button>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

export function UniversityCandidatesClient() {
  const [candidates, setCandidates] = useState<UniversityCandidate[]>([]);
  const [records, setRecords] = useState<RelatedRecords>({ openCampusEvents: [], campusEvaluations: {}, aiNotes: [] });
  const [isHighSchool, setHighSchool] = useState(false);
  const [comparisons, setComparisons] = useState<SchoolComparison[]>([]);
  const [comparison, setComparison] = useState<{ ids: string[]; role?: VisitQuestion["role"] } | null>(null);
  const comparisonIds = comparison?.ids;
  function setComparisonIds(ids: string[] | null) {
    setComparison(ids ? { ids } : null);
  }
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [createStep, setCreateStep] = useState<CreateStep>("search");
  const [sortOrder, setSortOrder] = useState<UniversitySortOrder>("interest");
  const [form, setForm] = useState<CandidateFormState>(createEmptyForm());
  const [pendingEditScrollId, setPendingEditScrollId] = useState<string | null>(null);
  const editRefs = useRef<Record<string, HTMLElement | null>>({});
  const detailRef = useRef<HTMLElement | null>(null);
  const selectedButton = useRef<HTMLButtonElement | null>(null);
  const intent = useNotebookIntent("schools");
  const handledIntent = useRef<typeof intent>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const storage = loadShinromiiStorage();
    setHighSchool(storage.profile.progressionStage === "high-school");
    setCandidates(storage.universityCandidates);
    setRecords(relatedRecords(storage));
    setComparisons(storage.schoolComparisons ?? []);
    setReady(true);
    setSortOrder(loadUniversitySortOrder());
  }, []);

  const sortedCandidates = useMemo(() => {
    const next = candidates.filter(item => (item.schoolKind === "high-school") === isHighSchool);

    if (sortOrder === "newest") {
      return next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    if (sortOrder === "oldest") {
      return next.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    if (sortOrder === "name") {
      return next.sort((a, b) => a.university.localeCompare(b.university, "ja"));
    }

    return next.sort((a, b) => {
      if (b.interest !== a.interest) {
        return b.interest - a.interest;
      }

      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [candidates, sortOrder, isHighSchool]);

  // Keep the order of each school's first result and of its individual programs.
  const schoolGroups = useMemo(() => {
    const groups = new Map<string, UniversityCandidate[]>();
    for (const program of sortedCandidates) {
      const key = schoolKey(program);
      const group = groups.get(key);
      if (group) group.push(program);
      else groups.set(key, [program]);
    }
    return Array.from(groups);
  }, [sortedCandidates]);

  useEffect(() => {
    if (!ready || !intent || handledIntent.current === intent) return;
    handledIntent.current = intent;
    setNotice("");
    if (intent.kind === "candidate") {
      const item = sortedCandidates.find(c => c.id === intent.candidateId);
      if (item) setSelectedId(item.id);
      else setNotice("この候補は現在の学校一覧にありません。");
    } else if (intent.kind === "compare") {
      const left = sortedCandidates.find(c => c.id === intent.leftId);
      const right = sortedCandidates.find(c => c.id === intent.rightId);
      if (left && right && canCompare(left, right) && findComparison(comparisons, left.id, right.id)) {
        setComparison({ ids: [left.id, right.id], role: intent.role });
      } else setNotice("この比較メモは現在の一覧にありません。");
    }
  }, [ready, intent, sortedCandidates, comparisons]);

  useEffect(() => {
    if (!selectedId || comparisonIds) return;
    const frame = requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId, comparisonIds]);

  function updateForm<K extends keyof CandidateFormState>(key: K, value: CandidateFormState[K]) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function openCreate() {
    setSelectedId(null);
    setIsCreating(true);
    setCreateStep("search");
    setEditingId(null);
    setCopyingId(null);
    setPendingEditScrollId(null);
    setForm(createEmptyForm());
  }

  function openManualCreate(universityName = "", master?: UniversityMaster | null) {
    setIsCreating(true);
    setCreateStep("form");
    setEditingId(null);
    setCopyingId(null);
    setPendingEditScrollId(null);
    setForm({
      ...createEmptyForm(),
      university: universityName,
      universityMasterId: master?.id,
      masterCheckedAt: master ? universitySource(master).checkedAt : undefined,
      masterAcademicYear: master ? universitySource(master).academicYear : undefined,
    });
  }

  function openEdit(candidate: UniversityCandidate) {
    setIsCreating(false);
    setCreateStep("form");
    setEditingId(candidate.id);
    setCopyingId(null);
    setSelectedId(null);
    setPendingEditScrollId(candidate.id);
    setForm(formFromCandidate(candidate));
  }

  /** Prefills the add form from an existing candidate; nothing is saved yet. */
  function openCopy(candidate: UniversityCandidate) {
    const copied = formFromCandidate(candidate);
    setIsCreating(false);
    setCreateStep("form");
    setEditingId(null);
    setCopyingId(candidate.id);
    setSelectedId(null);
    setPendingEditScrollId(copyEditorKey(candidate.id));
    setForm({
      ...copied,
      universityMasterId: undefined,
      facultyMasterId: undefined,
      masterCheckedAt: undefined,
      masterAcademicYear: undefined,
    });
  }

  function closeEditor() {
    setIsCreating(false);
    setCreateStep("search");
    setEditingId(null);
    setCopyingId(null);
    setPendingEditScrollId(null);
    setForm(createEmptyForm());
  }

  async function persistCandidate(nextCandidate: UniversityCandidate, replaceId?: string) {
    return tryWrite(({ universityCandidates: current, schoolComparisons = [] }) => {
      if (current.some(item => item.id !== replaceId && isSameUniversityFaculty(item, nextCandidate))) {
        throw new NotebookConflict("同じ学校・専攻の候補がすでにあります。");
      }
      if (replaceId) {
        const previous = current.find(item => item.id === replaceId);
        assertUnchanged(candidates.find(item => item.id === replaceId), previous);
        if (previous?.university !== nextCandidate.university && schoolComparisons.some(pair => includesCandidate(pair, replaceId))) {
          throw new NotebookConflict("比較メモがある学校です。別の学校は新しい候補として追加してください。校名を修正する場合は、先に比較メモを印刷・削除してください。");
        }
      }
      saveUniversityCandidates(replaceId
        ? current.map(item => item.id === replaceId ? nextCandidate : item)
        : [nextCandidate, ...current]);
      const stored = loadShinromiiStorage();
      setCandidates(stored.universityCandidates);
      setRecords(relatedRecords(stored));
      setComparisons(stored.schoolComparisons ?? []);
      setSelectedId(nextCandidate.id);
    });
  }

  async function handleSave() {
    if (form.url.trim() && !safeExternalUrl(form.url)) {
      window.alert("URLは http:// または https:// から始まるWebページを入力してください。");
      return;
    }
    if (!form.university.trim()) {
      window.alert(isHighSchool ? "高校名を入力してください。" : "大学名を入力してください。");
      return;
    }

    const existing = editingId ? candidates.find((item) => item.id === editingId) : undefined;
    const universityName = form.university.trim();
    const facultyName = form.faculty.trim();
    const namesUnchanged =
      existing && existing.university === universityName && existing.faculty === facultyName;
    const masterUniversity = form.universityMasterId
      ? findUniversityMasterById(form.universityMasterId)
      : null;
    const universityMasterId = namesUnchanged
      ? existing?.universityMasterId
      : masterUniversity && masterUniversity.name === universityName
        ? masterUniversity.id
        : undefined;
    const facultyMasterId = namesUnchanged
      ? existing?.facultyMasterId
      : universityMasterId &&
          masterUniversity?.faculties.some(
            (faculty) => faculty.id === form.facultyMasterId && faculty.name === facultyName,
          )
        ? form.facultyMasterId
        : undefined;

    const sameProgram = namesUnchanged && existing?.department === form.department.trim() &&
      (existing.studySchedule ?? "") === (form.studySchedule ?? "").trim();
    const source = masterUniversity ? universitySource(masterUniversity) : undefined;
    const keepSnapshot = isHighSchool ? sameProgram : namesUnchanged;
    const nextCandidate = normalizeUniversityCandidate({
      ...existing,
      schoolKind: isHighSchool ? "high-school" : existing?.schoolKind,
      highSchoolCode: isHighSchool && existing?.university === universityName ? existing.highSchoolCode : undefined,
      studySchedule: isHighSchool ? form.studySchedule?.trim() : undefined,
      selectionTime: isHighSchool && sameProgram ? existing?.selectionTime : undefined,
      id: editingId ?? createCandidateId(),
      createdAt: existing?.createdAt ?? todayString(),
      university: universityName,
      faculty: facultyName,
      department: form.department.trim(),
      url: form.url.trim(),
      interest: form.interest ?? 3,
      studentScore: form.studentScore,
      familyScore: form.familyScore,
      studentView: form.studentView.trim(),
      familyView: form.familyView.trim(),
      reason: form.reason.trim(),
      futureNote: form.futureNote.trim(),
      universityMasterId,
      facultyMasterId,
      masterCheckedAt: keepSnapshot ? existing?.masterCheckedAt : universityMasterId ? source?.checkedAt : undefined,
      masterAcademicYear: keepSnapshot ? existing?.masterAcademicYear : universityMasterId ? source?.academicYear : undefined,
      masterSourceUrl: keepSnapshot ? existing?.masterSourceUrl : universityMasterId ? source?.sourceUrl : undefined,
    });

    if (!await persistCandidate(nextCandidate, editingId ?? undefined)) {
      return;
    }

    closeEditor();
  }

  async function handleDelete(candidate: UniversityCandidate) {
    const linked = comparisons.filter(pair => includesCandidate(pair, candidate.id));
    const warning = linked.length ? `関連する比較メモ${linked.length}件も、両校の本人・保護者の分をまとめて削除します。相手の学校は候補に残ります。` : "";
    const label = [candidate.university, programName(candidate)].filter(Boolean).join(" ");
    const confirmed = window.confirm(`「${label}」を削除しますか？${warning}見学の質問・回答と相談メモは残ります。`);

    if (!confirmed) {
      return;
    }

    if (!await tryWrite(current => {
      assertUnchanged(candidate, current.universityCandidates.find(item => item.id === candidate.id));
      const pairs = current.schoolComparisons ?? [];
      assertUnchanged(linked, pairs.filter(pair => includesCandidate(pair, candidate.id)));
      const next = current.universityCandidates.filter(item => item.id !== candidate.id);
      const remaining = pairs.filter(pair => !includesCandidate(pair, candidate.id));
      saveShinromiiStorage({ ...current, universityCandidates: next, schoolComparisons: remaining });
      setCandidates(next);
      setRecords(relatedRecords(current));
      setComparisons(remaining);
    })) return;

    if (selectedId === candidate.id) {
      setSelectedId(null);
    }

    if (editingId === candidate.id || copyingId === candidate.id) {
      closeEditor();
    }
  }

  function handleSortChange(nextSortOrder: UniversitySortOrder) {
    setSortOrder(nextSortOrder);
    saveUniversitySortOrder(nextSortOrder);
  }

  function toggleDetail(id: string) {
    if (selectedId === id) selectedButton.current?.focus();
    setSelectedId((current) => (current === id ? null : id));
  }

  function renderCandidateEditor(title: string, description: string, editorId?: string) {
    return (
      <section
        ref={(node) => {
          if (editorId) {
            editRefs.current[editorId] = node;
          }
        }}
        className="panel inline-detail-card inline-editor-card"
      >
        <SectionHeader title={title} description={description} />

        <div className="form-stack">
          <div className="field-grid">
            <label className="field-block">
              <span className="field-label">{isHighSchool ? "高校名" : "大学名"}</span>
              <input
                className="text-input"
                type="text"
                value={form.university}
                onChange={(event) => updateForm("university", event.target.value)}
              />
            </label>

            <label className="field-block">
              <span className="field-label">{isHighSchool ? "学科（任意）" : "学部名（任意）"}</span>
              <input
                className="text-input"
                type="text"
                value={form.faculty}
                onChange={(event) => updateForm("faculty", event.target.value)}
              />
            </label>
          </div>

          <div className="field-grid">
            <label className="field-block">
              <span className="field-label">{isHighSchool ? "コース（任意）" : "学科名（任意）"}</span>
              <input
                className="text-input"
                type="text"
                value={form.department}
                onChange={(event) => updateForm("department", event.target.value)}
              />
            </label>

            <label className="field-block">
              <span className="field-label">{isHighSchool ? "高校URL（任意）" : "大学・学部URL（任意）"}</span>
              <input
                className="text-input"
                type="url"
                value={form.url}
                onChange={(event) => updateForm("url", event.target.value)}
              />
            </label>
          </div>

          {isHighSchool && <label className="field-block">課程（任意）
            <input className="text-input" value={form.studySchedule ?? ""} onChange={e => updateForm("studySchedule", e.target.value)} />
          </label>}
          <ScoreSelector
            label="気になる度"
            value={form.interest}
            onChange={(value) => updateForm("interest", value)}
          />

          <details className={styles.fold} open={Boolean(copyingId)}>
            <summary>本人・家族の評価とメモ（任意）</summary>
            <div className="form-stack">
              <div className="field-grid">
                <label className="field-block">
                  <span className="field-label">本人評価</span>
                  <select
                    className="text-input"
                    value={form.studentScore}
                    onChange={(event) =>
                      updateForm("studentScore", event.target.value as UniversityCandidate["studentScore"])
                    }
                  >
                    {evaluationOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field-block">
                  <span className="field-label">家族評価</span>
                  <select
                    className="text-input"
                    value={form.familyScore}
                    onChange={(event) =>
                      updateForm("familyScore", event.target.value as UniversityCandidate["familyScore"])
                    }
                  >
                    {evaluationOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field-block">
                <span className="field-label">本人メモ</span>
                <textarea
                  className="text-area"
                  rows={4}
                  value={form.studentView}
                  onChange={(event) => updateForm("studentView", event.target.value)}
                />
              </label>

              <label className="field-block">
                <span className="field-label">家族メモ</span>
                <textarea
                  className="text-area"
                  rows={4}
                  value={form.familyView}
                  onChange={(event) => updateForm("familyView", event.target.value)}
                />
              </label>

              <label className="field-block">
                <span className="field-label">志望理由・気になる理由（任意）</span>
                <textarea
                  className="text-area"
                  rows={4}
                  value={form.reason}
                  onChange={(event) => updateForm("reason", event.target.value)}
                />
              </label>

              <label className="field-block">
                <span className="field-label">将来の仕事・進路メモ（任意）</span>
                <textarea
                  className="text-area"
                  rows={4}
                  value={form.futureNote}
                  onChange={(event) => updateForm("futureNote", event.target.value)}
                />
              </label>
            </div>
          </details>

          <div className="action-row">
            <button type="button" className="action-button primary" onClick={handleSave}>
              保存する
            </button>
            <button type="button" className="action-button" onClick={closeEditor}>
              キャンセル
            </button>
          </div>
        </div>
      </section>
    );
  }

  function renderCandidateDetail(candidate: UniversityCandidate) {
    const facultyLabel = programName(candidate);
    const schoolUrl = safeExternalUrl(candidate.url);
    const facts = comparisonFacts(candidate);
    const currentSchool = candidate.universityMasterId ? findUniversityMasterById(candidate.universityMasterId) : null;
    const currentSource = currentSchool ? universitySource(currentSchool) : undefined;
    const savedSourceUrl = facts.url ?? safeExternalUrl(candidate.masterSourceUrl);
    const latestPrograms = candidate.highSchoolCode ? programsForSchool(candidate.highSchoolCode)
      .filter(p => programSources[p.source].year > (candidate.masterAcademicYear ?? "")) : [];
    const notes = [
      { label: "本人メモ", value: candidate.studentView.trim() },
      { label: "家族メモ", value: candidate.familyView.trim() },
      { label: "志望理由", value: candidate.reason.trim() },
      { label: "将来メモ", value: candidate.futureNote.trim() },
    ].filter((item) => item.value);

    return (
      <section key={candidate.id} ref={detailRef} tabIndex={-1} aria-label={`${candidate.university} ${facultyLabel}の詳細`}
        className={`uni-detail-card inline-detail-card ${styles.detail}`}>
        <div className="uni-detail-head">
          <div className="uni-detail-heading">
            <p className="uni-detail-eyebrow">候補詳細 · {candidate.createdAt.replaceAll("-", "/")} 登録</p>
            <h3 className="uni-detail-name">{candidate.university}</h3>
            {facultyLabel ? <p className="uni-detail-faculty">{facultyLabel}</p> : null}
          </div>
          <button type="button" className={styles.close} onClick={() => toggleDetail(candidate.id)}>閉じる</button>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.visit} onClick={() => openNotebook({ kind: "visit-new", candidateId: candidate.id })}>
            <UiIcon name="calendar" /> 見学予定を追加
          </button>
          <button type="button" className={styles.note} onClick={() => openNotebook({ kind: "note-new", candidateId: candidate.id })}>
            <UiIcon name="ai" /> 相談メモを書く
          </button>
        </div>
        <button type="button" className="compare-primary" onClick={() => setComparisonIds([candidate.id])}>
          もう1校と比べる <UiIcon name="chevron-right" />
        </button>
        {schoolUrl ? (
          <a href={schoolUrl} target="_blank" rel="noopener noreferrer" className={styles.site}>
            <UiIcon name="link" /> 登録した学校サイト（{new URL(schoolUrl).hostname}）
          </a>
        ) : (
          <button type="button" className={styles.site} onClick={() => openEdit(candidate)}>
            <UiIcon name="edit" /> {candidate.url ? "学校URLを修正" : "学校URLを登録"}
          </button>
        )}
        <LinkedRecords candidate={candidate} records={records} />
        <details className={styles.fold}>
          <summary>候補の編集・コピー・削除</summary>
          <CardActionBar actions={[
            { icon: "edit", label: "編集", onClick: () => openEdit(candidate) },
            { icon: "copy", label: "コピー", onClick: () => openCopy(candidate) },
            { icon: "delete", label: "削除", onClick: () => handleDelete(candidate), variant: "danger" },
          ]} />
        </details>
        <div className="uni-detail-sections">
          {candidate.highSchoolCode && <p>学校コード {candidate.highSchoolCode} · <a href={highSchoolMaster.sourceUrl}>学校名簿</a></p>}
          <section className={`uni-detail-section ${styles.sources}`}>
            {candidate.masterAcademicYear && <p>
              登録時の資料 · {candidate.masterAcademicYear}年度 · {candidate.masterCheckedAt ? `${candidate.masterCheckedAt}確認` : "確認日不明"}
              {candidate.selectionTime && ` · ${candidate.selectionTime}に選択`}
              {savedSourceUrl && <> · <a href={savedSourceUrl}>{facts.url ? facts.title : "保存した出典"}</a></>}
            </p>}
            {!facts.admission && <p>この候補の募集年度は未確認です。</p>}
            {latestPrograms.map(p => <p key={programLabel(p)}>確認済みの募集 · {programSources[p.source].year}年度 · <a href={programSources[p.source].url}>{programLabel(p)}</a></p>)}
            {currentSource && currentSource.academicYear !== candidate.masterAcademicYear && <p>
              現行資料（{currentSource.academicYear}年度） · <a href={currentSource.sourceUrl}>{currentSchool?.faculties.map(f => f.name).join("、")}</a>
            </p>}
          </section>

          <section className="uni-detail-section">
            <p className="uni-detail-section-title">評価</p>
            <div className="uni-interest-row">
              <span className="uni-eval-card-label">気になる度</span>
              <span className="uni-detail-score">
                {renderStars(candidate.interest)}
                <span className="uni-detail-score-value">{candidate.interest.toFixed(1)}</span>
              </span>
            </div>
            <div className="uni-eval-grid">
              <div className="uni-eval-card">
                <span className="uni-eval-card-label">本人</span>
                <span className="uni-eval-card-value">{candidate.studentScore}</span>
              </div>
              <div className="uni-eval-card">
                <span className="uni-eval-card-label">家族</span>
                <span className="uni-eval-card-value">{candidate.familyScore}</span>
              </div>
            </div>
          </section>

          {notes.length > 0 ? (
            <section className="uni-detail-section">
              <p className="uni-detail-section-title">考えていること</p>
              {notes.map((item) => (
                <div key={item.label} className="review-note">
                  <span className="review-note-label">{item.label}</span>
                  <p className="review-note-body preserve-lines">{item.value}</p>
                </div>
              ))}
            </section>
          ) : null}
        </div>
      </section>
    );
  }

  const openEditorKey = editingId ?? (copyingId ? copyEditorKey(copyingId) : null);

  useEffect(() => {
    if (!pendingEditScrollId || pendingEditScrollId !== openEditorKey) {
      return;
    }

    const element = editRefs.current[pendingEditScrollId];

    if (!element) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      element.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      setPendingEditScrollId(null);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [openEditorKey, pendingEditScrollId]);

  async function registerCandidate(candidate: UniversityCandidate) {
    if (!await persistCandidate(candidate)) return false;
    closeEditor();
    return true;
  }

  if (!ready) return <p role="status">候補を読み込み中…</p>;
  if (comparisonIds) {
    return <SchoolComparisonView candidates={sortedCandidates} comparisons={comparisons}
      ids={comparisonIds} answerRole={comparison.role} high={isHighSchool} events={records.openCampusEvents} onRegister={registerCandidate}
      onSaved={setComparisons} onSelect={setComparisonIds} />;
  }
  return (
    <div className="uni-page">
      <section className="list-section">
        <div className="list-section-head">
          <div className="list-section-copy">
            <h2 className="list-section-title">{isHighSchool ? "高校・学科候補" : "大学・学部候補"}</h2>
            <p className="list-section-note">{schoolGroups.length}校 · 候補{sortedCandidates.length}件を保存中</p>
          </div>
          <button
            type="button"
            className="list-add-button"
            onClick={openCreate}
            disabled={isCreating || Boolean(openEditorKey)}
            aria-label="候補を追加"
          >
            <UiIcon name="plus" className="list-add-icon" />
          </button>
        </div>

        {notice && <p role="status" className="muted-text">{notice}</p>}
        {!isCreating && !openEditorKey && (
          <ComparisonEntry candidates={sortedCandidates} comparisons={comparisons}
            high={isHighSchool} onSelect={setComparisonIds} />
        )}
        <label className="uni-sort">
          <span className="uni-sort-label">並び順</span>
          <select
            className="uni-sort-select"
            value={sortOrder}
            onChange={(event) => handleSortChange(event.target.value as UniversitySortOrder)}
          >
            <option value="interest">気になる度が高い順</option>
            <option value="newest">新しい順</option>
            <option value="oldest">古い順</option>
            <option value="name">学校名順</option>
          </select>
        </label>

        {isCreating && createStep === "form"
          ? renderCandidateEditor("候補を追加", "実際の進路検討で見返しやすい内容だけを入力")
          : null}
        {isCreating && createStep !== "form" ? (
          isHighSchool ? <HighSchoolSearchPanel onRegister={registerCandidate} onCancel={closeEditor} /> :
          <UniversitySearchPanel onRegister={registerCandidate} onCancel={closeEditor}
            onManual={(universityName, master) => openManualCreate(universityName, master)} />
        ) : null}

        <div className="uni-list">
          {sortedCandidates.length === 0 ? (
            <div className="empty-state">
              <p className="item-title small">まだ{isHighSchool ? "高校" : "大学"}の候補はありません</p>
              <p className="muted-text">気になる学校から気軽に登録できます。</p>
            </div>
          ) : (
            schoolGroups.map(([key, programs]) => {
              const selected = programs.find(item => item.id === selectedId);
              const editing = programs.find(item => item.id === editingId || item.id === copyingId);
              return (
                <div key={key} className="detail-stack uni-stack">
                  <article className={`uni-card ${styles.school} ${selected || editing ? "is-open" : ""}`}>
                    <div className={styles.heading}>
                      <span className="uni-card-icon">
                        <UiIcon name="university" className="uni-card-icon-svg" />
                      </span>
                      <h3 className="uni-card-name">{programs[0].university}</h3>
                      {programs.length > 1 && <span className={styles.count}>{programs.length}候補</span>}
                    </div>
                    {programs.map(item => (
                      <button key={item.id} type="button" className={styles.program}
                        ref={selectedId === item.id ? selectedButton : null}
                        aria-label={`${item.university} ${programName(item) || (isHighSchool ? "学科未定" : "学部未定")}の詳細${selectedId === item.id ? "を閉じる" : ""}`}
                        disabled={isCreating || Boolean(openEditorKey)}
                        aria-expanded={selectedId === item.id}
                        onClick={() => toggleDetail(item.id)}>
                        <span>
                          {programName(item) || (isHighSchool ? "学科未定" : "学部未定")}
                          <span className={styles.score}>
                            {renderStars(item.interest)} {item.interest.toFixed(1)}
                          </span>
                        </span>
                        <span className={styles.show}>
                          {selectedId === item.id ? "閉じる" : "詳細"} <UiIcon name="chevron-right" />
                        </span>
                      </button>
                    ))}
                  </article>
                  {selected && renderCandidateDetail(selected)}
                  {editing && (editing.id === editingId
                    ? renderCandidateEditor(
                        `${editing.university}を編集`,
                        "学校の情報や、本人・家族の評価とメモを変更できます。",
                        editing.id,
                      )
                    : renderCandidateEditor(
                        `${editing.university}をコピーして追加`,
                        "URLやメモもコピーされます。内容を確認してから保存してください。",
                        copyEditorKey(editing.id),
                      ))}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
