import { includesCandidate } from "@/lib/school-comparison";
import { loadAutosaveHistory, type AutosaveHistoryEntry } from "@/lib/shinromii-autosave";
import { isDemoMode } from "@/lib/shinromii-demo-mode";
import { assertUnchanged, writeNotebook } from "@/lib/notebook-writes";
import { type ShinromiiStorage, saveShinromiiStorage } from "@/lib/shinromii-storage";

export function restoreHistory(entry: AutosaveHistoryEntry, restored: ShinromiiStorage) {
  return writeNotebook(() => {
    assertUnchanged(entry, loadAutosaveHistory()[0]);
    if (!isDemoMode() && restored.meta?.isSample) throw new Error("demo");
    saveShinromiiStorage(restored);
  });
}

// Historical IDs are only a hint. Even these rows can contain the user's own edits.
const legacyIds = new Set<string>([
  "ai-note-chatgpt-english",
  "ai-note-claude-humanities",
  "campus-done-konan",
  "campus-done-otsuma-ds",
  "campus-next-hoshigaoka",
  "campus-plan-20260822-kyoritsu",
  "campus-plan-20260822-showa-integrated-info",
  "campus-plan-20260822-showa-international",
  "campus-upcoming-aoba",
  "campus-upcoming-hoshigaoka",
  "candidate-aoba-media",
  "candidate-hoshigaoka-management",
  "candidate-konan-global",
  "candidate-kyoritsu-womens",
  "candidate-showa-womens-integrated-info",
  "candidate-showa-womens-international",
  "grade-h1-1-biology",
  "grade-h1-1-chemistry",
  "grade-h1-1-english-communication",
  "grade-h1-1-health",
  "grade-h1-1-history",
  "grade-h1-1-home-economics",
  "grade-h1-1-information",
  "grade-h1-1-language-culture",
  "grade-h1-1-logic-expression",
  "grade-h1-1-math-1",
  "grade-h1-1-math-a",
  "grade-h1-1-modern-japanese",
  "grade-h1-1-pe",
  "grade-h1-1-public",
  "grade-h1-3-biology",
  "grade-h1-3-english",
  "grade-h1-3-japanese",
  "grade-h1-3-math",
  "grade-h2-1-english",
  "grade-h2-1-info",
  "grade-h2-1-japanese",
  "grade-h2-1-math",
  "qualification-eiken-2-pass-2026",
  "qualification-eiken-3",
  "qualification-eiken-3-pass-2022",
  "qualification-eiken-pre2",
  "qualification-eiken-pre2-pass-2024",
  "qualification-kanken-2",
]);

export function reviewRows(data: ShinromiiStorage) {
  if (data.meta?.isSample) return [];
  return [
    ...data.gradeRecords.map(g => ({id:g.id, label:[g.schoolYear,g.subject,"評定 " + (g.grade ?? "未登録")]})),
    ...data.qualifications.map(q => ({id:q.id, label:[q.name,q.scoreOrLevel,q.status]})),
    ...data.universityCandidates.map(c => ({
      id: c.id, label: [c.university, c.faculty, c.department],
      linked: !!data.schoolComparisons?.some(pair => includesCandidate(pair, c.id)),
    })),
    ...data.aiNotes.map(n => ({id:n.id, label:["相談メモ",n.title]})),
    ...data.openCampusEvents.map(e => ({id:e.id, label:["学校見学",e.eventDate,e.university,e.facultyDepartment],
      linked: !!(e.visitQuestions?.length || e.attachments?.length || data.campusEvaluations[e.id]?.length)})),
  ].filter(row => legacyIds.has(row.id)).map(row => ({
    id:row.id, label:row.label.filter(Boolean).join("　"), linked:"linked" in row && !!row.linked,
  }));
}

export function withoutSelected(data: ShinromiiStorage, selected: string[]): ShinromiiStorage {
  const rows = reviewRows(data);
  const keep = ({id}: {id:string}) => !selected.includes(id);
  if (data.meta?.isSample || rows.some(row => row.linked && !keep(row)) ||
      selected.some(id => rows.filter(row => row.id === id).length !== 1)) throw new Error("Cannot remove these rows");
  return { ...data, gradeRecords:data.gradeRecords.filter(keep), qualifications:data.qualifications.filter(keep),
    universityCandidates:data.universityCandidates.filter(keep), aiNotes:data.aiNotes.filter(keep),
    openCampusEvents:data.openCampusEvents.filter(keep) };
}
