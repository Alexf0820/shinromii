"use client";

import { mergeRows, NotebookConflict, saveProblem, writeNotebook } from "@/lib/notebook-writes";
import { openNotebook, useNotebookIntent } from "@/lib/notebook-navigation";
import { schoolLabel } from "@/lib/school-links";
import { localDate } from "@/lib/local-date";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CardActionBar } from "@/components/CardActionBar";
import { SectionHeader } from "@/components/SectionHeader";
import { ScoreSelector } from "@/components/ScoreSelector";
import { UiIcon } from "@/components/UiIcon";
import type { AiNote, AiProvider, ConsultationSourceKind, UniversityCandidate } from "@/data/mockData";
import { createShinromiiId } from "@/lib/shinromii-id";
import {
  loadAiNotesSortOrder,
  loadShinromiiStorage,
  saveAiNotes,
  saveAiNotesSortOrder,
} from "@/lib/shinromii-storage";
import type { AiNotesSortOrder } from "@/lib/shinromii-storage";
import styles from "./notes.module.css";

const providerOptions: AiProvider[] = [
  "ChatGPT",
  "Claude",
  "Gemini",
  "NotebookLM",
  "その他",
];

const sourceKindOptions: Array<{ id: ConsultationSourceKind; label: string }> = [
  { id: "family", label: "家族" },
  { id: "school", label: "学校・先生" },
  { id: "cram", label: "塾・予備校" },
  { id: "ai", label: "AI" },
  { id: "other", label: "その他" },
];

type FormState = {
  consultedAt: string;
  sourceKind: ConsultationSourceKind;
  sourceName: string;
  provider: AiProvider;
  title: string;
  consultationBody: string;
  answerBody: string;
  summary: string;
  relatedSchool: string;
  helpful: number | null;
  freeNote: string;
};

function createId() {
  return createShinromiiId("ai-note");
}

function todayString() {
  return localDate();
}

function createEmptyForm(): FormState {
  return {
    consultedAt: todayString(),
    sourceKind: "ai",
    sourceName: "ChatGPT",
    provider: "ChatGPT",
    title: "",
    consultationBody: "",
    answerBody: "",
    summary: "",
    relatedSchool: "",
    helpful: 3,
    freeNote: "",
  };
}

function formFromNote(note: AiNote): FormState {
  return {
    consultedAt: note.consultedAt,
    sourceKind: getNoteSourceKind(note),
    sourceName: getNoteSourceName(note),
    provider: note.provider,
    title: note.title,
    consultationBody: note.consultationBody,
    answerBody: note.answerBody,
    summary: note.summary,
    relatedSchool: note.relatedSchool,
    helpful: note.helpful,
    freeNote: note.freeNote,
  };
}

function handleCardKeyActivate(event: KeyboardEvent, action: () => void) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
}

function shorten(text: string, length: number) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length > length ? `${normalized.slice(0, length)}...` : normalized;
}

function formatNoteDate(date: string) {
  return date.replaceAll("-", ".");
}

function getSourceKindLabel(sourceKind: ConsultationSourceKind) {
  return sourceKindOptions.find((item) => item.id === sourceKind)?.label ?? "その他";
}

function getNoteSourceKind(note: AiNote): ConsultationSourceKind {
  return note.sourceKind ?? "ai";
}

function getNoteSourceName(note: AiNote): string {
  if (typeof note.sourceName === "string" && note.sourceName.trim().length > 0) {
    return note.sourceName.trim();
  }

  return getNoteSourceKind(note) === "ai" ? note.provider : "";
}

function formatNoteSource(note: AiNote) {
  const sourceKind = getNoteSourceKind(note);
  const sourceName = getNoteSourceName(note);

  if (sourceKind === "ai") {
    return sourceName ? `AI・${sourceName}` : "AI";
  }

  return getSourceKindLabel(sourceKind);
}

export function AiNotesClient() {
  const intent = useNotebookIntent("notes");
  const handledIntent = useRef<typeof intent>(null);
  const [candidates, setCandidates] = useState<UniversityCandidate[] | null>(null);
  const [notes, setNotes] = useState<AiNote[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<FormState>(createEmptyForm());
  const [sortOrder, setSortOrder] = useState<AiNotesSortOrder>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);
  const detailRefs = useRef<Record<string, HTMLElement | null>>({});
  const editorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const storage = loadShinromiiStorage();
    const highSchool = storage.profile.progressionStage === "high-school";
    setCandidates(storage.universityCandidates.filter(c => (c.schoolKind === "high-school") === highSchool));
    setNotes(storage.aiNotes);
    setSortOrder(loadAiNotesSortOrder());
  }, []);

  const schoolOptions = useMemo(() => [...new Set(candidates?.map(schoolLabel).filter(Boolean))], [candidates]);

  useEffect(() => {
    if (!intent || !candidates || handledIntent.current === intent) return;
    handledIntent.current = intent;
    if (intent.kind === "note-new") {
      const school = candidates.find(c => c.id === intent.candidateId);
      if (school) openCreate(schoolLabel(school));
    } else if (intent.kind === "note-detail" && notes.some(n => n.id === intent.noteId)) {
      setSelectedId(intent.noteId);
      setPendingScrollId(intent.noteId);
    }
  }, [intent, candidates, notes]);

  const sortedNotes = useMemo(() => {
    const next = [...notes];

    if (sortOrder === "oldest") {
      return next.sort((a, b) => a.consultedAt.localeCompare(b.consultedAt));
    }

    if (sortOrder === "helpful") {
      return next.sort((a, b) => {
        if (b.helpful !== a.helpful) {
          return b.helpful - a.helpful;
        }

        return b.consultedAt.localeCompare(a.consultedAt);
      });
    }

    return next.sort((a, b) => b.consultedAt.localeCompare(a.consultedAt));
  }, [notes, sortOrder]);

  const visibleNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) {
      return sortedNotes;
    }

    return sortedNotes.filter((item) => {
      const haystack = [
        item.title,
        item.summary,
        item.consultationBody,
        item.answerBody,
        formatNoteSource(item),
        item.relatedSchool,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [searchQuery, sortedNotes]);

  const formTitle = isCreating ? "相談メモを追加" : "相談メモを編集";

  function openCreate(relatedSchool = "") {
    setSaveError("");
    setConflict(false);
    setIsCreating(true);
    setEditingId(null);
    setSelectedId(null);
    setPendingScrollId(null);
    setForm({ ...createEmptyForm(), relatedSchool });
  }

  function openEdit(note: AiNote) {
    setSaveError("");
    setConflict(false);
    setIsCreating(false);
    setEditingId(note.id);
    setSelectedId(note.id);
    setPendingScrollId(null);
    setForm(formFromNote(note));
  }

  function closeEditor() {
    setSaveError("");
    setConflict(false);
    setIsCreating(false);
    setEditingId(null);
    setPendingScrollId(selectedId);
    setForm(createEmptyForm());
  }

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  const [conflict, setConflict] = useState(false);
  const [saveError, setSaveError] = useState("");
  const writing = useRef(false);

  async function persistNotes(next: AiNote[]) {
    if (writing.current) return false;
    writing.current = true;
    try {
      const saved = await writeNotebook(current => {
        saveAiNotes(mergeRows(notes, next, current.aiNotes));
        return loadShinromiiStorage().aiNotes;
      });
      setNotes(saved);
      setSaveError("");
      return true;
    } catch (error) {
      if (isCreating || editingId) {
        const simultaneous = error instanceof NotebookConflict;
        setConflict(simultaneous);
        setSaveError(simultaneous ? "別のタブがこのメモを変更しました。今の入力を別のメモとして残すか、最新の内容を読み込んでください。" : saveProblem(error));
      }
      else window.alert(saveProblem(error));
      return false;
    } finally {
      writing.current = false;
    }
  }

  async function handleSave(asCopy = false) {
    if (!form.title.trim() || !form.answerBody.trim()) {
      window.alert("タイトルと相談して分かったことを入力してください。");
      return;
    }

    const normalizedSourceName = form.sourceName.trim();
    const nextProvider =
      form.sourceKind === "ai"
        ? normalizedSourceName === "ChatGPT" ||
          normalizedSourceName === "Claude" ||
          normalizedSourceName === "Gemini" ||
          normalizedSourceName === "NotebookLM"
          ? normalizedSourceName
          : "その他"
        : "その他";

    const nextNote: AiNote = {
      id: !asCopy && editingId ? editingId : createId(),
      consultedAt: form.consultedAt,
      sourceKind: form.sourceKind,
      sourceName:
        form.sourceKind === "ai"
          ? normalizedSourceName || nextProvider
          : "",
      provider: nextProvider,
      title: form.title.trim(),
      consultationBody: form.consultationBody.trim(),
      answerBody: form.answerBody.trim(),
      summary: form.summary.trim(),
      relatedSchool: form.relatedSchool.trim(),
      helpful: form.helpful ?? 3,
      freeNote: form.freeNote.trim(),
    };

    const nextNotes = editingId && !asCopy
      ? notes.map((item) => (item.id === editingId ? nextNote : item))
      : [nextNote, ...notes];

    if (!await persistNotes(nextNotes)) return;
    closeEditor();
    setSearchQuery("");
    setSelectedId(nextNote.id);
    setPendingScrollId(nextNote.id);
  }

  async function handleDelete(note: AiNote) {
    const confirmed = window.confirm(`「${note.title}」を削除しますか？`);

    if (!confirmed) {
      return;
    }

    const nextNotes = notes.filter((item) => item.id !== note.id);
    if (!await persistNotes(nextNotes)) return;

    if (selectedId === note.id) {
      setSelectedId(null);
      setPendingScrollId(null);
    }
  }

  function handleSortChange(nextSortOrder: AiNotesSortOrder) {
    setSortOrder(nextSortOrder);
    saveAiNotesSortOrder(nextSortOrder);
  }

  function toggleDetail(id: string) {
    setSelectedId((current) => {
      const nextId = current === id ? null : id;

      if (nextId) {
        setPendingScrollId(nextId);
      } else {
        setPendingScrollId(null);
      }

      return nextId;
    });
  }

  function renderNoteDetail(note: AiNote) {
    const matches = candidates?.filter(c => schoolLabel(c) === note.relatedSchool);
    const school = matches?.length === 1 ? matches[0] : null;
    return (
      <section
        ref={(node) => {
          detailRefs.current[note.id] = node;
        }}
        className={`ai-detail-card inline-detail-card ${styles.target}`}
      >
        <div className="ai-detail-head">
          <div>
            <p className="ai-detail-eyebrow">相談詳細</p>
            <p className="ai-detail-title">{note.title}</p>
            <p className="ai-detail-meta">
              {formatNoteSource(note)} / {formatNoteDate(note.consultedAt)}
            </p>
          </div>
          <span className="ai-card-helpful">参考度 {note.helpful}</span>
        </div>

        <div className="ai-detail-sections">
          {note.relatedSchool && (school ? (
            <button type="button" className={styles.schoolLink}
              onClick={() => openNotebook({ kind: "candidate", candidateId: school.id })}>
              <UiIcon name="university" aria-hidden="true" />
              <span>{note.relatedSchool}</span>
              <UiIcon name="chevron-right" aria-hidden="true" />
            </button>
          ) : <p className={styles.schoolName}>{note.relatedSchool}</p>)}

          <section className="ai-detail-section">
            <p className="ai-detail-section-title">相談して分かったこと</p>
            <p className="ai-detail-answer preserve-lines">{note.answerBody}</p>
          </section>

          {note.consultationBody && (
            <section className="ai-detail-section">
              <p className="ai-detail-section-title">相談内容</p>
              <p className="ai-detail-prose preserve-lines">{note.consultationBody}</p>
            </section>
          )}

          {(note.summary || note.freeNote) && (
            <section className="ai-detail-section">
              <p className="ai-detail-section-title">整理メモ</p>
              {note.summary && (
                <div className="uni-detail-entry">
                  <span className="uni-detail-entry-label">要約</span>
                  <span className="uni-detail-entry-value preserve-lines">{note.summary}</span>
                </div>
              )}
              {note.freeNote && (
                <div className="uni-detail-entry">
                  <span className="uni-detail-entry-label">自由メモ</span>
                  <span className="uni-detail-entry-value preserve-lines">{note.freeNote}</span>
                </div>
              )}
            </section>
          )}

          <section className="ai-detail-section">
            <p className="ai-detail-section-title">関連情報</p>
            <div className="uni-detail-entry">
              <span className="uni-detail-entry-label">相談相手</span>
              <span className="uni-detail-entry-value">{getSourceKindLabel(getNoteSourceKind(note))}</span>
            </div>
            {getNoteSourceKind(note) === "ai" ? (
              <div className="uni-detail-entry">
                <span className="uni-detail-entry-label">AI</span>
                <span className="uni-detail-entry-value">{getNoteSourceName(note) || "未入力"}</span>
              </div>
            ) : null}
            <div className="uni-detail-entry">
              <span className="uni-detail-entry-label">参考度</span>
              <span className="uni-detail-entry-value">{note.helpful}</span>
            </div>
          </section>
        </div>
      </section>
    );
  }

  function renderEditor() {
    return (
      <section ref={editorRef} className={`panel inline-detail-card inline-editor-card ${styles.target}`}>
        <SectionHeader title={formTitle} description="タイトルと分かったことの2つで保存できます。" />
        <div className="form-stack">
          <div className="field-block">
            <div className={styles.schoolRow}>
              <label className="field-label" htmlFor="note-school">関連校（任意）</label>
              {schoolOptions.length > 0 && (
                <select
                  className={styles.schoolPicker}
                  aria-label="候補から選ぶ"
                  value=""
                  onChange={event => updateForm("relatedSchool", event.target.value)}
                >
                  <option disabled value="">候補から選ぶ</option>
                  {schoolOptions.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              )}
            </div>
            <input
              id="note-school"
              className="text-input"
              type="text"
              value={form.relatedSchool}
              onChange={event => updateForm("relatedSchool", event.target.value)}
              placeholder="学校名・学部・学科を入力"
            />
          </div>

          <label className="field-block">
            <span className="field-label">タイトル / 相談テーマ <span className={styles.required}>必須</span></span>
            <input
              className="text-input"
              type="text"
              required
              value={form.title}
              onChange={event => updateForm("title", event.target.value)}
              placeholder="例　見学で確認したいこと"
            />
          </label>

          <label className="field-block">
            <span className="field-label">相談して分かったこと <span className={styles.required}>必須</span></span>
            <textarea
              className="text-area"
              rows={4}
              required
              value={form.answerBody}
              onChange={event => updateForm("answerBody", event.target.value)}
              placeholder="例　実習の時間割を先生に聞いてみる"
            />
            <span className="field-help">{form.answerBody.length.toLocaleString()} 文字</span>
          </label>

          <details className={styles.extras}>
            <summary>
              <span className={styles.consultation}>
                <span>{form.consultedAt ? formatNoteDate(form.consultedAt) : "相談日未設定"}</span>
                <span>{getSourceKindLabel(form.sourceKind)}{form.sourceKind === "ai" && form.sourceName && `・${form.sourceName}`}</span>
                <UiIcon name="edit" aria-label="相談日と相手を変更" width={17} height={17} />
              </span>
            </summary>
            <div className="form-stack">
              <div className="field-grid">
                <label className="field-block">
                  <span className="field-label">相談日</span>
                  <input
                    className="text-input"
                    type="date"
                    value={form.consultedAt}
                    onChange={(event) => updateForm("consultedAt", event.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">相談相手</span>
                  <select
                    className="text-input"
                    value={form.sourceKind}
                    onChange={(event) => {
                      const nextSourceKind = event.target.value as ConsultationSourceKind;
                      updateForm("sourceKind", nextSourceKind);

                      if (nextSourceKind === "ai") {
                        updateForm("provider", "ChatGPT");
                        updateForm("sourceName", "ChatGPT");
                        return;
                      }

                      updateForm("provider", "その他");
                      updateForm("sourceName", "");
                    }}
                  >
                    {sourceKindOptions.map((sourceKind) => (
                      <option key={sourceKind.id} value={sourceKind.id}>
                        {sourceKind.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {form.sourceKind === "ai" ? (
                <div className="field-grid">
                  <label className="field-block">
                    <span className="field-label">AIサービス</span>
                    <select
                      className="text-input"
                      value={form.provider}
                      onChange={(event) => {
                        const nextProvider = event.target.value as AiProvider;
                        updateForm("provider", nextProvider);
                        updateForm("sourceName", nextProvider === "その他" ? "" : nextProvider);
                      }}
                    >
                      {providerOptions.map((provider) => (
                        <option key={provider} value={provider}>
                          {provider}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}

              {form.sourceKind === "ai" && form.provider === "その他" ? (
                <label className="field-block">
                  <span className="field-label">AIサービス名（任意）</span>
                  <input
                    className="text-input"
                    type="text"
                    value={form.sourceName}
                    onChange={(event) => updateForm("sourceName", event.target.value)}
                    placeholder="その他のAIサービス名"
                  />
                </label>
              ) : null}
            </div>
          </details>

          <details className={styles.extras}>
            <summary>相談内容・要約・参考度・自由メモ（任意）</summary>
            <div className="form-stack">
              <label className="field-block">
                <span className="field-label">話した内容・相談した内容</span>
                <textarea
                  className="text-area"
                  rows={4}
                  value={form.consultationBody}
                  onChange={event => updateForm("consultationBody", event.target.value)}
                  placeholder="家族や先生、AIなどに相談した内容"
                />
              </label>

              <label className="field-block">
                <span className="field-label">要約メモ</span>
                <textarea
                  className="text-area"
                  rows={3}
                  value={form.summary}
                  onChange={event => updateForm("summary", event.target.value)}
                  placeholder="一覧で見返しやすい短めの要約"
                />
                <span className="field-help">家族向けのまとめで相談メモを選ぶと、タイトルと要約が入ります。</span>
              </label>

              <ScoreSelector
                label="参考度"
                value={form.helpful}
                onChange={value => updateForm("helpful", value)}
              />

              <label className="field-block">
                <span className="field-label">自由メモ</span>
                <textarea
                  className="text-area"
                  rows={3}
                  value={form.freeNote}
                  onChange={event => updateForm("freeNote", event.target.value)}
                  placeholder="家族と話したこと、次に確認したいことなど"
                />
              </label>
            </div>
          </details>

          {saveError && <div className="save-error" role="alert">
            <p>{saveError}</p>
            {conflict && <div className="action-row">
              <button type="button" className="action-button" onClick={() => void handleSave(true)}>別のメモとして保存</button>
              <button type="button" className="action-button" onClick={() => {
                if (window.confirm("今の入力を破棄して最新の内容を表示しますか？")) window.location.reload();
              }}>最新の内容を読み込む</button>
            </div>}
            <button className="card-action" type="button" onClick={async () => {
              try {
                await navigator.clipboard.writeText([form.consultedAt, form.title, form.consultationBody, form.answerBody,
                  form.summary, form.relatedSchool, form.freeNote].join("\n"));
                setSaveError("入力内容をコピーしました。保存は完了していません。");
              } catch { setSaveError("自動コピーできません。入力欄の文字を選択してコピーしてください。"); }
            }}>入力をコピー</button>
          </div>}
          <div className="action-row">
            <button type="button" className="action-button primary" onClick={() => void handleSave()} disabled={conflict}>
              {saveError ? "もう一度保存する" : "保存する"}
            </button>
            <button type="button" className="action-button" onClick={closeEditor}>
              キャンセル
            </button>
          </div>
        </div>
      </section>
    );
  }

  useEffect(() => {
    if (!pendingScrollId || pendingScrollId !== selectedId) {
      return;
    }

    const element = detailRefs.current[pendingScrollId];

    if (!element) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      element.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      setPendingScrollId(null);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [pendingScrollId, selectedId]);

  useEffect(() => {
    if (isCreating || editingId) editorRef.current?.scrollIntoView({ block: "start" });
  }, [isCreating, editingId]);

  if (isCreating || editingId) {
    return <div className="ai-page">{renderEditor()}</div>;
  }

  return (
    <div className="ai-page">
      <section className="list-section">
        <div className="list-section-head">
          <div className="list-section-copy">
            <h2 className="list-section-title">相談メモ</h2>
            <p className="list-section-note">
              {notes.length > 0
                ? `${notes.length}件を保存中`
                : "進路について相談したことをまとめて残せます"}
            </p>
          </div>
          <button type="button" className="list-add-button" onClick={() => openCreate()} aria-label="相談メモを追加">
            <UiIcon name="plus" className="list-add-icon" />
          </button>
        </div>

        <label className="ai-search">
          <span className="uni-sort-label">検索</span>
          <input
            className="ai-search-input"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="タイトル・内容・相談相手・関連校"
          />
        </label>

        <label className="uni-sort">
          <span className="uni-sort-label">並び順</span>
          <select
            className="uni-sort-select"
            value={sortOrder}
            onChange={(event) => handleSortChange(event.target.value as AiNotesSortOrder)}
          >
            <option value="newest">新しい順</option>
            <option value="oldest">古い順</option>
            <option value="helpful">参考度が高い順</option>
          </select>
        </label>

        <div className="ai-list">
          {notes.length === 0 ? (
            <div className="empty-state">
              <p className="item-title small">まだ相談メモがありません</p>
              <p className="muted-text">右上の＋から保存できます。</p>
            </div>
          ) : visibleNotes.length === 0 ? (
            <div className="empty-state">
              <p className="item-title small">該当する相談メモがありません</p>
              <p className="muted-text">検索条件を変えてみてください。</p>
            </div>
          ) : (
            visibleNotes.map((item) => (
              <div key={item.id} className="detail-stack ai-stack">
                <article className={`ai-card ${selectedId === item.id ? "is-open" : ""}`}>
                  <div
                    className="card-tap-area"
                    role="button"
                    tabIndex={0}
                    aria-expanded={selectedId === item.id}
                    onClick={() => toggleDetail(item.id)}
                    onKeyDown={(event) => handleCardKeyActivate(event, () => toggleDetail(item.id))}
                  >
                    <div className="ai-card-head">
                      <span className="ai-card-icon">
                        <UiIcon name="ai" className="ai-card-icon-svg" />
                      </span>
                      <div className="ai-card-copy">
                        <p className="ai-card-title">{item.title}</p>
                        <p className="ai-card-meta">
                          {formatNoteSource(item)} / {formatNoteDate(item.consultedAt)}
                        </p>
                      </div>
                      <span className="ai-card-helpful">参考度 {item.helpful}</span>
                    </div>
                    {item.relatedSchool && (
                      <p className={styles.schoolName}>
                        <UiIcon name="university" aria-hidden="true" />
                        {item.relatedSchool}
                      </p>
                    )}
                    {item.summary && <p className="ai-card-summary">{shorten(item.summary, 72)}</p>}
                  </div>
                  <CardActionBar
                    actions={[
                      {
                        icon: "detail",
                        label: selectedId === item.id ? "閉じる" : "詳細",
                        onClick: () => toggleDetail(item.id),
                      },
                      {
                        icon: "edit",
                        label: "編集",
                        onClick: () => openEdit(item),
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

                {selectedId === item.id ? renderNoteDetail(item) : null}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
