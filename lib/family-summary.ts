import type { ShinromiiStorage } from "@/lib/shinromii-storage";
import { gradePeriodLabel, normalizePeriodSystem, resolveGradePeriod } from "@/lib/grade-periods";

export const sections = { schools: "学校・学部・学科", visits: "見学日と参加状況", grades: "科目と評定", exams: "資格と結果", notes: "相談メモのタイトルと要約" };
export type Section = keyof typeof sections;

// Only the fields shown in the preview are written. No hidden profile, IDs, attachments or full consultation text.
export function familySummary(storage: ShinromiiStorage, selected: Section[]) {
  const blocks: string[] = [];
  for (const key of selected) {
    let rows: string[] = [];
    switch (key) {
      case "schools": rows = storage.universityCandidates.map(c => [c.university,c.faculty,c.department].filter(Boolean).join("　")); break;
      case "visits": rows = storage.openCampusEvents.map(e => [e.eventDate || "未定",e.university,e.status].join("　")); break;
      case "grades": rows = storage.gradeRecords.map(g => [g.schoolYear,
        gradePeriodLabel(resolveGradePeriod(g), normalizePeriodSystem(storage.gradePeriodSystem)), g.subject,g.grade ?? "未登録"].join("　")); break;
      case "exams": rows = storage.qualifications.map(q => [q.name,q.scoreOrLevel,q.status].join("　")); break;
      case "notes": rows = storage.aiNotes.map(n => [n.title,n.summary].join("　")); break;
    }
    if (rows.length) blocks.push("【" + sections[key] + "】\n" + rows.join("\n"));
  }
  return blocks.length ? ["SHINROMii　" + (storage.meta?.isSample ? "デモの記録" : "家族用のまとめ"), ...blocks].join("\n\n") : "";
}
