import type { SchoolComparison } from "@/lib/school-comparison";
import { normalizeUniversityCandidate } from "@/lib/university-candidate";
import { validateBackupStorage } from "@/lib/backup-validation";
import { normalizePeriodSystem, type GradePeriodSystem } from "@/lib/grade-periods";
import { normalizeSchoolSubjectsTemplate, getSchoolSubjectsTemplate, type SchoolSubjectsTemplate } from "@/lib/school-subject-templates";
import { isDemoMode, scopedStorageKey } from "@/lib/shinromii-demo-mode";
import { createDemoSample, upgradeDemoPeriods } from "@/lib/shinromii-demo-sample";
import { normalizeEikenScores } from "@/lib/eiken";
import { normalizeExamScores } from "@/lib/grading-rule";
import {
  normalizeCampusEvaluationEntries,
  normalizeCampusEvaluators,
  normalizeCampusEvaluations,
  normalizeOpenCampusEvent,
  createDefaultCampusEvaluators,
} from "@/lib/oc-record";
import {
  createDefaultIdentity,
  normalizeAiNoteMeta,
  normalizeCampusEvaluationEntryMeta,
  normalizeGradeRecordMeta,
  normalizeIdentity,
  normalizeOpenCampusEventMeta,
  normalizeQualificationMeta,
  normalizeUniversityCandidateMeta,
  signInIdentity,
  signOutIdentity,
  syncStudentProfileDisplayName,
  type AuthMethod,
  type ShinromiiIdentity,
} from "@/lib/shinromii-identity";
import { AUTOSAVE_HISTORY_KEY, recordAutosaveSnapshot } from "@/lib/shinromii-autosave";
import type {
  AiNote,
  CampusEvaluation,
  CampusEvaluationEntry,
  CampusEvaluator,
  GradeRecord,
  OpenCampusEvent,
  QualificationRecord,
  UniversityCandidate,
} from "@/data/mockData";
import { createEmptyProfile, normalizeUserProfile, type UserProfile } from "@/lib/user-profile";

export const STORAGE_KEY = "SHINROMII::storage::v1";
export const STORAGE_VERSION = 9;
export const STORAGE_UPDATED_EVENT = "shinromii:storage-updated";
const AI_NOTES_SORT_KEY = "SHINROMII::ai-notes-sort::v1";
const UNIVERSITY_SORT_KEY = "SHINROMII::university-sort::v1";

export type ShinromiiStorage = {
  version: number;
  aiNotes: AiNote[];
  campusEvaluators: CampusEvaluator[];
  campusEvaluations: Record<string, CampusEvaluationEntry[]>;
  universityCandidates: UniversityCandidate[];
  schoolComparisons?: SchoolComparison[];
  gradeRecords: GradeRecord[];
  qualifications: QualificationRecord[];
  openCampusEvents: OpenCampusEvent[];
  profile: UserProfile;
  setupCompleted: boolean;
  identity: ShinromiiIdentity;
  /** デモ専用の印。通常ノートには配布用の記録を補わない。 */
  meta?: { isSample: true; demoPeriodsVersion?: 2 };
  gradePeriodSystem?: GradePeriodSystem;
  schoolSubjects?: SchoolSubjectsTemplate;
};

/** Never seed a normal notebook, even before setup or when opening a deep link. */
export function buildDefaultStorage(): ShinromiiStorage {
  return isDemoMode() ? createDemoSample() : createBlankShinromiiStorage();
}

/** 新規ユーザーの最初の保存用。配布シードは入れない。 */
export function createBlankShinromiiStorage(): ShinromiiStorage {
  const profile = createEmptyProfile();
  const identity = createDefaultIdentity(profile);

  return {
    version: STORAGE_VERSION,
    aiNotes: [],
    campusEvaluators: createDefaultCampusEvaluators(),
    campusEvaluations: {},
    universityCandidates: [],
    gradeRecords: [],
    qualifications: [],
    openCampusEvents: [],
    profile,
    identity,
    setupCompleted: false,
  };
}

/** キーが無い端末への書き込みは空のノートから始める。既存キーは従来どおり読む。 */
function loadStorageForMutation(): ShinromiiStorage {
  if (!canUseStorage() || window.localStorage.getItem(scopedStorageKey(STORAGE_KEY)) === null) {
    return createBlankShinromiiStorage();
  }

  return loadShinromiiStorage();
}

/** 得点は保存時期によって形が違うため、読み込み時に現在の形へそろえる。 */
function normalizeGradeRecords(records: GradeRecord[]): GradeRecord[] {
  return records.map((record) => {
    const scores = normalizeExamScores(record?.scores);
    const next = { ...record };

    if (scores) {
      next.scores = scores;
    } else {
      delete next.scores;
    }

    return next;
  });
}

/** 英検スコアは後から足した任意項目。無い古いデータはそのまま読む。 */
function normalizeQualifications(records: QualificationRecord[]): QualificationRecord[] {
  return records.map((record) => {
    const next: QualificationRecord = {
      ...record,
      examDate: typeof record?.examDate === "string" ? record.examDate : "",
    };
    const eikenScores = normalizeEikenScores(record?.eikenScores);

    if (eikenScores) {
      next.eikenScores = eikenScores;
    } else {
      delete next.eikenScores;
    }

    if (record?.kind === "eiken") {
      next.kind = "eiken";
    } else {
      delete next.kind;
    }

    return next;
  });
}

function normalizeAiNotes(records: AiNote[]): AiNote[] {
  return records.flatMap((record) => {
    if (!record || typeof record !== "object" || typeof record.id !== "string") {
      return [];
    }

    const sourceKind =
      record.sourceKind === "family" ||
      record.sourceKind === "school" ||
      record.sourceKind === "cram" ||
      record.sourceKind === "ai" ||
      record.sourceKind === "other"
        ? record.sourceKind
        : "ai";
    const normalizedProvider =
      typeof record.provider === "string" && record.provider.trim().length > 0 ? record.provider.trim() : "";

    const sourceName =
      typeof record.sourceName === "string" && record.sourceName.trim().length > 0
        ? record.sourceName.trim()
        : sourceKind === "ai"
          ? normalizedProvider
          : "";

    return [
      {
        ...record,
        sourceKind,
        sourceName,
      },
    ];
  });
}

function normalizeCampusEvaluationsForStudent(
  evaluations: Record<string, CampusEvaluation | CampusEvaluationEntry[]>,
  studentProfileId: string,
): Record<string, CampusEvaluationEntry[]> {
  return Object.fromEntries(
    Object.entries(normalizeCampusEvaluations(evaluations)).map(([key, value]) => [
      key,
      value.map((entry) => normalizeCampusEvaluationEntryMeta(entry, studentProfileId)),
    ]),
  );
}

function storageSnapshotPayload(storage: ShinromiiStorage) {
  return {
    version: STORAGE_VERSION,
    aiNotes: storage.aiNotes,
    campusEvaluators: storage.campusEvaluators,
    campusEvaluations: storage.campusEvaluations,
    universityCandidates: storage.universityCandidates,
    ...(storage.schoolComparisons?.length ? { schoolComparisons: storage.schoolComparisons } : {}),
    gradeRecords: storage.gradeRecords,
    qualifications: storage.qualifications,
    openCampusEvents: storage.openCampusEvents,
    profile: storage.profile,
    setupCompleted: storage.setupCompleted,
    identity: storage.identity,
    ...(storage.gradePeriodSystem !== undefined ? { gradePeriodSystem: normalizePeriodSystem(storage.gradePeriodSystem) } : {}),
    ...(normalizeSchoolSubjectsTemplate(storage.schoolSubjects) ? { schoolSubjects: normalizeSchoolSubjectsTemplate(storage.schoolSubjects) } : {}),
    ...(storage.meta?.isSample === true ? { meta: { isSample: true as const, ...(storage.meta?.demoPeriodsVersion === 2 ? { demoPeriodsVersion: 2 as const } : {}) } } : {}),
  };
}

type CoerceOptions = {
  /** 既存端末の移行時のみ、学年の初期値を高校1年にする。成績データは触らない。 */
  existingInstallation?: boolean;
  /** バックアップ復元。マイ情報が無い古いファイルは未登録のまま読む。 */
  fromBackup?: boolean;
};

type PartialShinromiiStorageLike = Omit<
  Partial<ShinromiiStorage>,
  "campusEvaluators" | "campusEvaluations"
> & {
  campusEvaluators?: CampusEvaluator[];
  campusEvaluations?: Record<string, CampusEvaluation | CampusEvaluationEntry[]>;
};

function coerceStorageValues(
  parsed: PartialShinromiiStorageLike,
  fallback: ShinromiiStorage,
  options: CoerceOptions = {},
): ShinromiiStorage {
  const existingInstallation = options.existingInstallation === true;
  const fromBackup = options.fromBackup === true;
  const hasStoredProfile = "profile" in parsed && parsed.profile != null;
  const profile = normalizeUserProfile(parsed.profile, {
    defaultSchoolYear: existingInstallation && !hasStoredProfile && !fromBackup ? "high-1" : "",
  });
  const identity = normalizeIdentity(parsed.identity, profile);
  const currentStudentProfileId = identity.session.currentStudentProfileId;

  return {
    version: STORAGE_VERSION,
    aiNotes: Array.isArray(parsed.aiNotes)
      ? normalizeAiNotes(parsed.aiNotes).map((record) => normalizeAiNoteMeta(record, currentStudentProfileId))
      : fallback.aiNotes,
    campusEvaluators: Array.isArray(parsed.campusEvaluators)
      ? normalizeCampusEvaluators(parsed.campusEvaluators as CampusEvaluator[])
      : fallback.campusEvaluators,
    campusEvaluations:
      parsed.campusEvaluations && typeof parsed.campusEvaluations === "object"
        ? normalizeCampusEvaluationsForStudent(
            parsed.campusEvaluations as Record<string, CampusEvaluation | CampusEvaluationEntry[]>,
            currentStudentProfileId,
          )
        : fallback.campusEvaluations,
    universityCandidates: Array.isArray(parsed.universityCandidates)
      ? parsed.universityCandidates.map((record) =>
          normalizeUniversityCandidateMeta(normalizeUniversityCandidate(record), currentStudentProfileId),
        )
      : fallback.universityCandidates,
    ...(parsed.schoolComparisons?.length ? { schoolComparisons: parsed.schoolComparisons } : {}),
    gradeRecords: Array.isArray(parsed.gradeRecords)
      ? normalizeGradeRecords(parsed.gradeRecords).map((record) =>
          normalizeGradeRecordMeta(record, currentStudentProfileId),
        )
      : fallback.gradeRecords,
    qualifications: Array.isArray(parsed.qualifications)
      ? normalizeQualifications(parsed.qualifications).map((record) =>
          normalizeQualificationMeta(record, currentStudentProfileId),
        )
      : fallback.qualifications,
    openCampusEvents: Array.isArray(parsed.openCampusEvents)
      ? parsed.openCampusEvents.map((event) =>
          normalizeOpenCampusEventMeta(normalizeOpenCampusEvent(event), currentStudentProfileId),
        )
      : fallback.openCampusEvents,
    profile,
    setupCompleted: fromBackup || existingInstallation || parsed.setupCompleted === true,
    identity,
    ...(parsed.gradePeriodSystem !== undefined ? { gradePeriodSystem: normalizePeriodSystem(parsed.gradePeriodSystem) } : {}),
    ...(normalizeSchoolSubjectsTemplate(parsed.schoolSubjects) ? { schoolSubjects: normalizeSchoolSubjectsTemplate(parsed.schoolSubjects) } : {}),
    ...(parsed.meta?.isSample === true ? { meta: { isSample: true as const, ...(parsed.meta?.demoPeriodsVersion === 2 ? { demoPeriodsVersion: 2 as const } : {}) } } : {}),
  };
}

export function parseBackupStorageData(candidate: unknown): ShinromiiStorage | null {
  if (!validateBackupStorage(candidate, STORAGE_VERSION)) return null;
  try {
    return coerceStorageValues(candidate as Partial<ShinromiiStorage>, createBlankShinromiiStorage(), { fromBackup: true });
  } catch {
    return null;
  }
}

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

// A migration may normalize the shape, but never invent or remove user records.
function readShinromiiStorageInternal(options: { persistMaintenanceMigrations: boolean }): ShinromiiStorage {
  const fallback = buildDefaultStorage();
  if (!canUseStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(scopedStorageKey(STORAGE_KEY));
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    if (!Number.isInteger(parsed?.version) || parsed.version < 1 || parsed.version > STORAGE_VERSION) return fallback;
    const normalized = coerceStorageValues(parsed, fallback, { existingInstallation: parsed.version < STORAGE_VERSION });
    if (options.persistMaintenanceMigrations && isDemoMode()) {
      const upgraded = upgradeDemoPeriods(normalized);
      if (upgraded !== normalized) saveShinromiiStorage(upgraded);
      return upgraded;
    }
    return normalized;
  } catch {
    return fallback;
  }
}

export function notebookRevision() {
  return window.localStorage.getItem(scopedStorageKey(STORAGE_KEY));
}

export function checkNotebookReadable() {
  const raw = notebookRevision();
  if (raw === null) return;
  try {
    const value = JSON.parse(raw);
    if (value?.version === STORAGE_VERSION && validateBackupStorage(value, STORAGE_VERSION)) return;
    // The first three schemas did not yet include all collections.
    if (Number.isInteger(value?.version) && value.version >= 1 && value.version < STORAGE_VERSION &&
        validateBackupStorage({ ...createBlankShinromiiStorage(), ...value }, STORAGE_VERSION)) return;
  } catch { /* keep unreadable or newer data intact */ }
  throw new Error("保存済みのノートを読み取れません。上書きを止めました。元のデータを保管してください。");
}

export function readShinromiiStorageSnapshot(): ShinromiiStorage {
  return readShinromiiStorageInternal({
    persistMaintenanceMigrations: false,
  });
}

export function loadShinromiiStorage(): ShinromiiStorage {
  return readShinromiiStorageInternal({
    persistMaintenanceMigrations: true,
  });
}

export function saveShinromiiStorage(next: ShinromiiStorage) {
  if (!canUseStorage()) throw new Error("このブラウザでは保存できません。");
  checkNotebookReadable();
  const payload = storageSnapshotPayload({
    ...next,
    ...(isDemoMode() ? { meta: { ...next.meta, isSample: true as const } } : {}),
    version: STORAGE_VERSION,
  });
  const serialized = JSON.stringify(payload);
  if (!validateBackupStorage(JSON.parse(serialized), STORAGE_VERSION)) {
    throw new Error("内容を確認できなかったため、保存を中止しました。入力内容を控えてください。");
  }
  const raw = notebookRevision();
  if (raw === serialized) return;
  const historyKey = scopedStorageKey(AUTOSAVE_HISTORY_KEY);
  const lastHistory = window.localStorage.getItem(historyKey);
  const previous = raw === null ? null : readShinromiiStorageSnapshot();
  // Keep both the previous document and its previous undo slot when a write fails.
  let recorded = false;
  try {
    if (previous) {
      recordAutosaveSnapshot(storageSnapshotPayload(previous));
      recorded = true;
    }
    window.localStorage.setItem(scopedStorageKey(STORAGE_KEY), serialized);
  } catch (error) {
    if (recorded) {
      if (lastHistory === null) window.localStorage.removeItem(historyKey);
      else window.localStorage.setItem(historyKey, lastHistory);
    }
    throw error;
  }
  window.dispatchEvent(new CustomEvent(STORAGE_UPDATED_EVENT));
}

export function hasExistingShinromiiInstallation() {
  return canUseStorage() && window.localStorage.getItem(scopedStorageKey(STORAGE_KEY)) !== null;
}

/** ストレージキーがある端末は既存ユーザー。新規でキーが無いときだけ初回セットアップを案内する。 */
export function shouldShowFirstSetup() {
  if (!canUseStorage()) return false;
  const raw = window.localStorage.getItem(scopedStorageKey(STORAGE_KEY));
  if (raw === null) return true;
  try {
    const data = JSON.parse(raw);
    return data.setupCompleted === false && !!normalizeSchoolSubjectsTemplate(data.schoolSubjects);
  } catch { return false; }
}

const RESUME_SETUP_KEY = "SHINROMII::resume-setup";

export function markResumeSetup() {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return;
  }

  window.sessionStorage.setItem(scopedStorageKey(RESUME_SETUP_KEY), "1");
}

export function clearResumeSetup() {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return;
  }

  window.sessionStorage.removeItem(scopedStorageKey(RESUME_SETUP_KEY));
}

export function shouldResumeSetup() {
  return (
    typeof window !== "undefined" &&
    typeof window.sessionStorage !== "undefined" &&
    window.sessionStorage.getItem(scopedStorageKey(RESUME_SETUP_KEY)) === "1"
  );
}

export function saveUserProfile(profile: UserProfile, setupCompleted = true) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    profile: normalizeUserProfile(profile),
    identity: syncStudentProfileDisplayName(current.identity, normalizeUserProfile(profile)),
    setupCompleted,
  });
}

export function markSetupFinished(profile?: UserProfile) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    profile: normalizeUserProfile(profile ?? current.profile),
    identity: syncStudentProfileDisplayName(
      current.identity,
      normalizeUserProfile(profile ?? current.profile),
    ),
    setupCompleted: true,
  });
}

export function saveFirstSetupNotebook(storage: ShinromiiStorage) {
  const schoolSubjects = readSchoolSubjectSettings();
  saveShinromiiStorage({
    ...createBlankShinromiiStorage(),
    ...storage,
    ...(schoolSubjects ? { schoolSubjects } : {}),
    version: STORAGE_VERSION,
    profile: normalizeUserProfile(storage.profile),
    identity: normalizeIdentity(storage.identity, normalizeUserProfile(storage.profile)),
    setupCompleted: true,
  });
}

/** 再セットアップ完了。既存の相談・添付などを残し、セットアップで触った項目だけ更新する。 */
export function saveResumedSetupNotebook(storage: Pick<
  ShinromiiStorage,
  | "profile"
  | "gradeRecords"
  | "qualifications"
  | "universityCandidates"
  | "openCampusEvents"
  | "campusEvaluations"
  | "campusEvaluators"
>) {
  const current = loadShinromiiStorage();
  saveShinromiiStorage({
    ...current,
    profile: normalizeUserProfile(storage.profile),
    gradeRecords: storage.gradeRecords,
    qualifications: storage.qualifications,
    universityCandidates: storage.universityCandidates.map((record) => normalizeUniversityCandidate(record)),
    openCampusEvents: storage.openCampusEvents.map((event) => normalizeOpenCampusEvent(event)),
    campusEvaluators: normalizeCampusEvaluators(storage.campusEvaluators),
    campusEvaluations: normalizeCampusEvaluationsForStudent(
      storage.campusEvaluations,
      current.identity.session.currentStudentProfileId,
    ),
    identity: syncStudentProfileDisplayName(current.identity, normalizeUserProfile(storage.profile)),
    setupCompleted: true,
  });
}

export function saveAiNotes(nextAiNotes: AiNote[]) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    aiNotes: nextAiNotes.map((record) =>
      normalizeAiNoteMeta(record, current.identity.session.currentStudentProfileId),
    ),
  });
}

export function saveCampusEvaluation(campusId: string, evaluation: CampusEvaluation) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    campusEvaluations: {
      ...current.campusEvaluations,
      [campusId]: normalizeCampusEvaluationsForStudent(
        {
          [campusId]: normalizeCampusEvaluationEntries(campusId, evaluation),
        },
        current.identity.session.currentStudentProfileId,
      )[campusId],
    },
  });
}

export function saveCampusEvaluations(nextEvaluations: Record<string, CampusEvaluationEntry[]>) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    campusEvaluations: normalizeCampusEvaluationsForStudent(
      nextEvaluations,
      current.identity.session.currentStudentProfileId,
    ),
  });
}

export function saveCampusEvaluationState(
  nextEvaluations: Record<string, CampusEvaluationEntry[]>,
  nextEvaluators: CampusEvaluator[],
) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    campusEvaluators: normalizeCampusEvaluators(nextEvaluators),
    campusEvaluations: normalizeCampusEvaluationsForStudent(
      nextEvaluations,
      current.identity.session.currentStudentProfileId,
    ),
  });
}

export function saveUniversityCandidates(nextCandidates: UniversityCandidate[]) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    universityCandidates: nextCandidates.map((record) =>
      normalizeUniversityCandidateMeta(
        normalizeUniversityCandidate(record),
        current.identity.session.currentStudentProfileId,
      ),
    ),
  });
}

export function saveGradeRecords(nextGradeRecords: GradeRecord[]) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    gradeRecords: nextGradeRecords.map((record) =>
      normalizeGradeRecordMeta(record, current.identity.session.currentStudentProfileId),
    ),
  });
}

export function saveQualifications(nextQualifications: QualificationRecord[]) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    qualifications: nextQualifications.map((record) =>
      normalizeQualificationMeta(record, current.identity.session.currentStudentProfileId),
    ),
  });
}

export function saveOpenCampusEvents(nextOpenCampusEvents: OpenCampusEvent[], removedId?: string) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    ...(removedId ? {
      campusEvaluations: Object.fromEntries(Object.entries(current.campusEvaluations).filter(([id]) => id !== removedId)),
    } : {}),
    openCampusEvents: nextOpenCampusEvents.map((event) =>
      normalizeOpenCampusEventMeta(
        normalizeOpenCampusEvent(event),
        current.identity.session.currentStudentProfileId,
      ),
    ),
  });
}

export function signInForLocalPreview(method: AuthMethod) {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    identity: signInIdentity(current.identity, { method }),
  });
}

export function signOutForLocalPreview() {
  const current = loadStorageForMutation();
  saveShinromiiStorage({
    ...current,
    identity: signOutIdentity(current.identity),
  });
}

export type AiNotesSortOrder = "newest" | "oldest" | "helpful";

export function loadAiNotesSortOrder(): AiNotesSortOrder {
  if (!canUseStorage()) {
    return "newest";
  }

  const stored = window.localStorage.getItem(scopedStorageKey(AI_NOTES_SORT_KEY));

  if (stored === "oldest" || stored === "helpful" || stored === "newest") {
    return stored;
  }

  return "newest";
}

export function saveAiNotesSortOrder(sortOrder: AiNotesSortOrder) {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(scopedStorageKey(AI_NOTES_SORT_KEY), sortOrder);
}

export type UniversitySortOrder = "interest" | "newest" | "oldest" | "name";

export function loadUniversitySortOrder(): UniversitySortOrder {
  if (!canUseStorage()) {
    return "interest";
  }

  const stored = window.localStorage.getItem(scopedStorageKey(UNIVERSITY_SORT_KEY));

  if (stored === "newest" || stored === "oldest" || stored === "name" || stored === "interest") {
    return stored;
  }

  return "interest";
}

export function saveUniversitySortOrder(sortOrder: UniversitySortOrder) {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(scopedStorageKey(UNIVERSITY_SORT_KEY), sortOrder);
}

/** Read subject metadata without maintenance migrations or fallback seed data. */
export function readSchoolSubjectSettings() {
  if (!canUseStorage()) return undefined;
  try {
    const raw = window.localStorage.getItem(scopedStorageKey(STORAGE_KEY));
    return raw ? normalizeSchoolSubjectsTemplate(JSON.parse(raw).schoolSubjects) : undefined;
  } catch { return undefined; }
}

export function inspectSchoolTemplateTarget() {
  if (isDemoMode()) throw new Error("デモモードでは適用できません。通常モードで開いてください。");
  if (!canUseStorage()) throw new Error("この端末では保存できません。");
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) return { hasGrades: false, replacing: false };
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error("保存データを確認できないため、適用を中止しました。"); }
  if (!data || data.version !== STORAGE_VERSION || !parseBackupStorageData(data)) {
    throw new Error("保存データを確認できないため、適用を中止しました。");
  }
  return { hasGrades: data.gradeRecords.length > 0, replacing: !!data.schoolSubjects };
}

export function applySchoolSubjectsTemplate(key: string) {
  const template = getSchoolSubjectsTemplate(key);
  if (!template) throw new Error("科目テンプレートが見つかりません。");
  // Recheck at save time: a different tab may have saved grades after confirmation opened.
  const target = inspectSchoolTemplateTarget();
  if (target.hasGrades) throw new Error("成績が登録されています。成績への影響を避けるため、このバージョンでは適用できません。");
  const current = hasExistingShinromiiInstallation() ? readShinromiiStorageSnapshot() : createBlankShinromiiStorage();
  saveShinromiiStorage({ ...current, schoolSubjects: template });
}

/** 学校制度だけを保存し、成績レコードは変更しない。 */
export function saveGradePeriodSystem(system: GradePeriodSystem) {
  saveShinromiiStorage({ ...loadStorageForMutation(), gradePeriodSystem: normalizePeriodSystem(system) });
}
