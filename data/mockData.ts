import type { ExamScores } from "@/lib/grading-rule";

export type DashboardStat = {
  label: string;
  value: string;
  note: string;
  tone: string;
};

export type RecentItem = {
  date: string;
  title: string;
  description: string;
};

export type CampusSummary = {
  id: string;
  university: string;
  program: string;
  status: string;
  date: string;
  note: string;
};

export type OpenCampusStatus = "検討中" | "予約済み" | "参加済み" | "不参加";

export type OpenCampusLink = {
  id: string;
  label: string;
  url: string;
  createdAt: string;
  updatedAt: string;
};

export type OpenCampusAttachmentMeta = {
  id: string;
  ocId: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
};

export type DataSourceType = "manual" | "image" | "import" | "ai";

export type ImportStatus = "draft" | "pending_confirmation" | "confirmed" | "rejected";

export type DataRecordMeta = {
  studentProfileId?: string;
  sourceType?: DataSourceType;
  importStatus?: ImportStatus;
  confidence?: number;
  confirmedByUser?: boolean;
};

export type GradeSchoolYear = "中1" | "中2" | "中3" | "高1" | "高2" | "高3";

export type GradeTerm = "1学期" | "2学期" | "3学期" | "学年末";

export type GradeRecord = {
  id: string;
  schoolYear: GradeSchoolYear;
  term: GradeTerm;
  /** 共通期間ID。termは旧バックアップ互換用として保持。 */
  periodId?: import("@/lib/grade-periods").GradePeriodId;
  subject: string;
  grade: number;
  memo: string;
  createdAt: string;
  updatedAt: string;
  /** 中間・期末の素点。中間が未実施の科目は midterm が null になる。 */
  scores?: ExamScores;
} & DataRecordMeta;

export type QualificationStatus = "取得済み" | "受験予定" | "結果待ち";

export type EikenCefr = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type EikenScores = {
  cse?: number;
  reading?: number;
  listening?: number;
  writing?: number;
  speaking?: number;
  cefr?: EikenCefr;
};

export type QualificationRecord = {
  id: string;
  name: string;
  scoreOrLevel: string;
  examDate: string;
  status: QualificationStatus;
  memo: string;
  createdAt: string;
  updatedAt: string;
  /** 将来の資格タイプ用。未設定でも英検名から判定する。 */
  kind?: "eiken";
  eikenScores?: EikenScores;
} & DataRecordMeta;

export type UniversityCandidate = {
  id: string;
  createdAt: string;
  university: string;
  faculty: string;
  department: string;
  url: string;
  interest: number;
  studentScore: "かなり高い" | "高い" | "検討中" | "低い";
  familyScore: "かなり高い" | "高い" | "検討中" | "低い";
  studentView: string;
  familyView: string;
  reason: string;
  futureNote: string;
  schoolKind?: "high-school" | "university";
  highSchoolCode?: string;
  studySchedule?: string;
  selectionTime?: string;
  masterSourceUrl?: string;
  /** マスターから登録した場合の大学ID。手入力では付けない。 */
  universityMasterId?: string;
  /** マスターから学部を選んだ場合の学部ID。手入力では付けない。 */
  facultyMasterId?: string;
  masterCheckedAt?: string;
  masterAcademicYear?: string;
} & DataRecordMeta;

export type LegacyUniversityCandidate = {
  url: string;
  studentScore: string;
  familyScore: string;
  studentView: string;
  familyView: string;
};

export type AiProvider =
  | "ChatGPT"
  | "Claude"
  | "Gemini"
  | "NotebookLM"
  | "その他";

export type ConsultationSourceKind =
  | "family"
  | "school"
  | "cram"
  | "ai"
  | "other";

export type AiNote = {
  id: string;
  consultedAt: string;
  provider: AiProvider;
  sourceKind?: ConsultationSourceKind;
  sourceName?: string;
  title: string;
  consultationBody: string;
  answerBody: string;
  summary: string;
  relatedSchool: string;
  helpful: number;
  freeNote: string;
} & DataRecordMeta;

export type CampusEvaluationCategory =
  | "atmosphere"
  | "curriculum"
  | "students"
  | "access"
  | "career";

export type CampusCategoryScores = Record<CampusEvaluationCategory, number | null>;

export type OcLookForId =
  | "class"
  | "faculty"
  | "students"
  | "campus"
  | "facility"
  | "access"
  | "career"
  | "english"
  | "exam"
  | "other";

export type OcPointTagId =
  | "class"
  | "faculty"
  | "students"
  | "campus"
  | "facility"
  | "teacher"
  | "career"
  | "english"
  | "access"
  | "other";

export type OcSimpleMark = "great" | "good" | "ok" | "poor";

export type OcAspiration = "want" | "keep" | "unsure" | "drop";

export type OcTrialMatch = "as_expected" | "unexpected";

export type OcSimpleRatings = {
  campus?: OcSimpleMark;
  students?: OcSimpleMark;
  learning?: OcSimpleMark;
  access?: OcSimpleMark;
};

export type OcTrialLesson = {
  courseName?: string;
  instructor?: string;
  date?: string;
  expected?: string;
  match?: OcTrialMatch;
  noticed?: string;
};

export type CampusEvaluatorRole = "self" | "guardian" | "family" | "other" | "legacy";

export type CampusEvaluator = {
  id: string;
  name: string;
  role: CampusEvaluatorRole;
  createdAt: string;
  updatedAt: string;
};

export type CampusEvaluation = {
  overall: number | null;
  goodPoint: string;
  badPoint: string;
  studentComment: string;
  familyComment: string;
  freeNote: string;
  categoryScores: CampusCategoryScores;
  simpleRatings?: OcSimpleRatings;
  aspiration?: OcAspiration;
  goodTags?: OcPointTagId[];
  goodOther?: string;
  concernTags?: OcPointTagId[];
  concernOther?: string;
  wantToKnow?: string;
  trialLesson?: OcTrialLesson;
} & DataRecordMeta;

export type CampusEvaluationEntry = CampusEvaluation & {
  id: string;
  evaluatorId: string;
  evaluatorName: string;
  evaluatorRole: CampusEvaluatorRole;
  createdAt: string;
  updatedAt: string;
  legacyLabel?: string;
};

export type CampusVisit = {
  id: string;
  university: string;
  program: string;
  date: string;
  evaluation?: CampusEvaluation;
};

export type VisitQuestion = {
  role: "student" | "guardian";
  question: string;
  checked: boolean;
  answer: string;
};

export type OpenCampusEvent = {
  id: string;
  university: string;
  facultyDepartment: string;
  eventName: string;
  eventType: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  status: OpenCampusStatus;
  companionMemo: string;
  meetingPlace: string;
  accessMemo: string;
  dayMemo: string;
  links: OpenCampusLink[];
  attachments: OpenCampusAttachmentMeta[];
  createdAt: string;
  updatedAt: string;
  lookFor?: OcLookForId[];
  lookForOther?: string;
  visitQuestions?: VisitQuestion[];
} & DataRecordMeta;

export const recentItems: RecentItem[] = [
  {
    date: "2026.08.20",
    title: "データ保存の仕組みを改善",
    description: "今後のクラウド保存・家族共有に向けて、データ保存の基盤を改善",
  },
  {
    date: "2026.08.20",
    title: "バックアップ機能を整理",
    description: "自動復旧用バックアップを最新1世代に整理し、手動バックアップはこれまで通り利用可能",
  },
  {
    date: "2026.08.14",
    title: "成績・評定の登録に対応",
    description: "学年・学期ごとの評定保存、編集、削除と平均表示が使えるように更新",
  },
  {
    date: "2026.08.14",
    title: "資格・検定の登録に対応",
    description: "資格の保存、編集、削除と、取得状況の管理ができるように更新",
  },
  {
    date: "2026.08.14",
    title: "大学・学部候補の追加・編集UIを公開",
    description: "候補の保存、並び替え、詳細確認、編集、削除が使えるように更新",
  },
];
