"use client";

import { assertUnchanged, tryWrite, NotebookConflict } from "@/lib/notebook-writes";
import { localDate } from "@/lib/local-date";
import { safeExternalUrl } from "@/lib/safe-external-url";

import { highSchoolMaster, programLabel, programsForSchool, programSources } from "@/lib/high-school-master";
import { ComparisonEntry, SchoolComparisonView } from "@/components/universities/SchoolComparisonView";
import { includesCandidate, type SchoolComparison } from "@/lib/school-comparison";
import { HighSchoolSearchPanel } from "@/components/universities/HighSchoolSearchPanel";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CardActionBar } from "@/components/CardActionBar";
import { SectionHeader } from "@/components/SectionHeader";
import { ScoreSelector } from "@/components/ScoreSelector";
import { UiIcon } from "@/components/UiIcon";
import { UniversitySearchPanel } from "@/components/universities/UniversitySearchPanel";
import type { UniversityCandidate } from "@/data/mockData";
import { createShinromiiId } from "@/lib/shinromii-id";
import { isSameUniversityFaculty, normalizeUniversityCandidate } from "@/lib/university-candidate";
import {
  findUniversityMasterById,
  universityMaster,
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
import type { UniversitySortOrder } from "@/lib/shinromii-storage";

function handleCardKeyActivate(event: KeyboardEvent, action: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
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

function shorten(text: string, maxLength: number) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}...` : normalized;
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

export function UniversityCandidatesClient() {
  const [candidates, setCandidates] = useState<UniversityCandidate[]>([]);
  const [isHighSchool, setHighSchool] = useState(false);
  const [comparisons, setComparisons] = useState<SchoolComparison[]>([]);
  const [comparisonIds, setComparisonIds] = useState<string[] | null>(null);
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

  useEffect(() => {
    const storage = loadShinromiiStorage();
    setHighSchool(storage.profile.progressionStage === "high-school");
    setCandidates(storage.universityCandidates);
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

  function updateForm<K extends keyof CandidateFormState>(key: K, value: CandidateFormState[K]) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function openCreate() {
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
    const confirmed = window.confirm(`「${candidate.university} ${candidate.faculty}」を削除しますか？${warning}`);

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
    if (editingId || copyingId) {
      closeEditor();
    }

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
    const facultyLabel = [candidate.studySchedule, candidate.faculty, candidate.department].filter(Boolean).join(" / ");
    const currentSchool = candidate.universityMasterId ? findUniversityMasterById(candidate.universityMasterId) : null;
    const currentSource = currentSchool ? universitySource(currentSchool) : undefined;
    const savedSourceUrl = safeExternalUrl(candidate.masterSourceUrl ?? (candidate.universityMasterId && candidate.masterAcademicYear === universityMaster.academicYear ? universityMaster.sourceUrl : ""));
    const latestPrograms = candidate.highSchoolCode ? programsForSchool(candidate.highSchoolCode)
      .filter(p => programSources[p.source].year > (candidate.masterAcademicYear ?? "")) : [];
    const notes = [
      { label: "本人メモ", value: candidate.studentView.trim() },
      { label: "家族メモ", value: candidate.familyView.trim() },
      { label: "志望理由", value: candidate.reason.trim() },
      { label: "将来メモ", value: candidate.futureNote.trim() },
    ].filter((item) => item.value);

    return (
      <section className="uni-detail-card inline-detail-card">
        <div className="uni-detail-head">
          <div className="uni-detail-heading">
            <p className="uni-detail-eyebrow">候補詳細</p>
            <p className="uni-detail-name">{candidate.university}</p>
            {facultyLabel ? <p className="uni-detail-faculty">{facultyLabel}</p> : null}
          </div>
          <div className="uni-detail-score">
            {renderStars(candidate.interest)}
            <span className="uni-detail-score-value">{candidate.interest.toFixed(1)}</span>
          </div>
        </div>

        <button type="button" className="compare-primary" onClick={() => setComparisonIds([candidate.id])}>
          もう1校と比べる <UiIcon name="chevron-right" />
        </button>
        <div className="uni-detail-sections">
          {candidate.highSchoolCode && <p>学校コード {candidate.highSchoolCode} · <a href={highSchoolMaster.sourceUrl}>学校名簿</a></p>}
          {candidate.masterAcademicYear && <section className="uni-detail-section">
            <p>登録時の資料 · {candidate.masterAcademicYear}年度 · {candidate.masterCheckedAt}確認
              {candidate.selectionTime && ` · ${candidate.selectionTime}に選択`}
              {savedSourceUrl && <> · <a href={savedSourceUrl}>出典</a></>}</p>
            {latestPrograms.map(p => <p key={programLabel(p)}>確認済みの募集 · {programSources[p.source].year}年度 · <a href={programSources[p.source].url}>{programLabel(p)}</a></p>)}
            {currentSource && currentSource.academicYear !== candidate.masterAcademicYear && <p>
              現行資料（{currentSource.academicYear}年度） · <a href={currentSource.sourceUrl}>{currentSchool?.faculties.map(f => f.name).join("、")}</a>
            </p>}
          </section>}
          {candidate.url ? (
            <section className="uni-detail-section">
              <p className="uni-detail-section-title">基本情報</p>
              <div className="review-note">
                <span className="review-note-label">URL</span>
                {safeExternalUrl(candidate.url) ? (
                  <a className="uni-detail-link" href={safeExternalUrl(candidate.url)}>{candidate.url}</a>
                ) : (
                  <span>{candidate.url}（URLを確認してください）</span>
                )}
              </div>
            </section>
          ) : null}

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
      ids={comparisonIds} high={isHighSchool} onRegister={registerCandidate}
      onSaved={setComparisons} onSelect={setComparisonIds} />;
  }
  return (
    <div className="uni-page">
      <section className="list-section">
        <div className="list-section-head">
          <div className="list-section-copy">
            <h2 className="list-section-title">{isHighSchool ? "高校・学科候補" : "大学・学部候補"}</h2>
            <p className="list-section-note">{sortedCandidates.length}件を保存中</p>
          </div>
          <button
            type="button"
            className="list-add-button"
            onClick={openCreate}
            aria-label="候補を追加"
          >
            <UiIcon name="plus" className="list-add-icon" />
          </button>
        </div>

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
            sortedCandidates.map((item) => (
              <div key={item.id} className="detail-stack uni-stack">
                <article
                  className={`uni-card ${selectedId === item.id || editingId === item.id ? "is-open" : ""}`}
                >
                  <div
                    className="card-tap-area"
                    role="button"
                    tabIndex={0}
                    aria-expanded={selectedId === item.id}
                    onClick={() => toggleDetail(item.id)}
                    onKeyDown={(event) => handleCardKeyActivate(event, () => toggleDetail(item.id))}
                  >
                    <div className="uni-card-head">
                      <span className="uni-card-icon">
                        <UiIcon name="university" className="uni-card-icon-svg" />
                      </span>
                      <div className="uni-card-copy">
                        <p className="uni-card-name">{item.university}</p>
                        <p className="uni-card-faculty">
                          {[item.studySchedule, item.faculty, item.department].filter(Boolean).join(" / ") || "まだ決めていない"}
                        </p>
                      </div>
                      <span className="heart-shell" aria-hidden="true">
                        ♡
                      </span>
                    </div>

                    <div className="uni-card-score">
                      {renderStars(item.interest)}
                      <span className="uni-card-score-value">{item.interest.toFixed(1)}</span>
                    </div>

                    <div className="uni-card-badges">
                      <span className="pill-person">本人 {item.studentScore}</span>
                      <span className="pill-family">家族 {item.familyScore}</span>
                      <span className="pill-updated">
                        最終更新 {item.createdAt.replaceAll("-", "/")}
                      </span>
                    </div>

                    <p className="uni-card-memo">
                      <span className="uni-card-memo-label">本人メモ</span>
                      {item.studentView ? shorten(item.studentView, 88) : "まだ入力されていません"}
                    </p>
                  </div>

                  {safeExternalUrl(item.url) ? (
                    <a className="uni-card-link" href={safeExternalUrl(item.url)} onClick={(event) => event.stopPropagation()}>
                      <UiIcon name="link" className="subject-action-icon" />
                      学校ページを見る
                    </a>
                  ) : null}

                  <CardActionBar
                    actions={[
                      {
                        icon: "detail",
                        label: selectedId === item.id ? "閉じる" : "詳細",
                        onClick: () => toggleDetail(item.id),
                      },
                      {
                        icon: "edit",
                        label: editingId === item.id ? "閉じる" : "編集",
                        onClick: () => (editingId === item.id ? closeEditor() : openEdit(item)),
                      },
                      {
                        icon: "copy",
                        label: copyingId === item.id ? "閉じる" : "コピー",
                        onClick: () => (copyingId === item.id ? closeEditor() : openCopy(item)),
                      },
                      {
                        icon: "delete",
                        label: "削除",
                        onClick: () => handleDelete(item),
                        variant: "danger",
                      },
                    ]}
                  />
                </article>

                {selectedId === item.id ? renderCandidateDetail(item) : null}
                {editingId === item.id
                  ? renderCandidateEditor(
                      `${item.university}を編集`,
                      "実際の進路検討で見返しやすい内容だけを入力",
                      item.id,
                    )
                  : null}
                {copyingId === item.id
                  ? renderCandidateEditor(
                      `${item.university}をコピーして追加`,
                      "希望する学科などを変更して保存すると、新しい候補として追加されます",
                      copyEditorKey(item.id),
                    )
                  : null}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
