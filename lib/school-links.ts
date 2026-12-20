import type { AiNote, OpenCampusEvent, UniversityCandidate, VisitQuestion } from "@/data/mockData";
import type { ShinromiiStorage } from "@/lib/shinromii-storage";
import { schoolName } from "@/lib/school-comparison";

export function schoolKey(c: UniversityCandidate) {
  return (c.schoolKind === "high-school" ? "high:" : "univ:") + schoolName(c);
}

export function programName(c: UniversityCandidate) {
  return [c.studySchedule, c.faculty, c.department].filter(Boolean).join(" / ");
}

export function schoolLabel(c: UniversityCandidate) {
  return [c.university, programName(c)].filter(Boolean).join(" ・ ");
}

function normalized(s: string) {
  return s.normalize("NFKC").toLowerCase().replace(/\s/g, "");
}

function matches(c: UniversityCandidate, event: OpenCampusEvent) {
  return schoolName(c) === schoolName({ ...c, university: event.university }) &&
    (!event.facultyDepartment.trim() || normalized(event.facultyDepartment) === normalized(programName(c)));
}

export function visitsForCandidate(c: UniversityCandidate, events: OpenCampusEvent[]) {
  return events.filter(event => matches(c, event));
}

export function notesForCandidate(c: UniversityCandidate, notes: AiNote[]) {
  const label = normalized(schoolLabel(c));
  return notes.filter(note => normalized(note.relatedSchool) === label ||
    schoolName({ ...c, university: note.relatedSchool }) === schoolName(c));
}

// Name-only entries can be listed for the whole school. Don't assign private
// answers to a specific course when the link is ambiguous.
export function candidateForVisit(event: OpenCampusEvent, candidates: UniversityCandidate[]) {
  const exact = candidates.filter(c => matches(c, event));
  return exact.length === 1 ? exact[0] : undefined;
}

export function questionsForVisit(event: OpenCampusEvent, data: ShinromiiStorage) {
  const candidate = candidateForVisit(event, data.universityCandidates);
  const pairs = (data.schoolComparisons ?? []).filter(pair => candidate &&
    (pair.left.candidateId === candidate.id || pair.right.candidateId === candidate.id));
  const rows: VisitQuestion[] = [...(event.visitQuestions ?? [])];
  const fromComparison = new Set<string>();
  const seen = new Set(rows.map(questionKey));
  for (const pair of pairs) {
    const side = pair.left.candidateId === candidate?.id ? pair.left : pair.right;
    for (const role of ["student", "guardian"] as const) {
      for (const line of side[role].questions.split(/\r?\n/)) {
        const question = line.trim();
        if (!question) continue;
        const key = questionKey({ role, question });
        fromComparison.add(key);
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ role, question, checked: false, answer: "" });
      }
    }
  }
  return { rows, fromComparison, pairs };
}

export function questionKey(row: Pick<VisitQuestion, "role" | "question">) {
  return row.role + "/" + row.question.trim();
}

export function questionCountForVisit(event: OpenCampusEvent, data: ShinromiiStorage) {
  return questionsForVisit(event, data).rows.length;
}
