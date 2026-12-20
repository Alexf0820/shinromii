import type { UniversityCandidate } from "@/data/mockData";

export type VisitNotes = { commute: string; learning: string; questions: string };
export type ComparisonSide = {
  candidateId: string;
  student: VisitNotes;
  guardian: VisitNotes;
};
export type SchoolComparison = {
  left: ComparisonSide;
  right: ComparisonSide;
};

export function newSide(candidateId: string): ComparisonSide {
  const empty = { commute: "", learning: "", questions: "" };
  return { candidateId, student: { ...empty }, guardian: { ...empty } };
}

export function schoolName(candidate: UniversityCandidate) {
  const name = candidate.university.normalize("NFKC").replace(/\s/g, "").toLowerCase();
  return candidate.schoolKind === "high-school"
    ? name.replace(/^東京都立/, "都立").replace(/高等学校$/, "高校")
    : name;
}

// A different faculty, course or schedule at the same school is still one school.
export function canCompare(a: UniversityCandidate, b: UniversityCandidate) {
  const high = a.schoolKind === "high-school";
  if (a.id === b.id || high !== (b.schoolKind === "high-school")) return false;
  const first = schoolName(a);
  const second = schoolName(b);
  if (!first || !second || first === second) return false;
  const code = high ? "highSchoolCode" : "universityMasterId";
  return !a[code] || !b[code] || a[code] !== b[code];
}

export function includesCandidate(pair: SchoolComparison, id: string) {
  return pair.left.candidateId === id || pair.right.candidateId === id;
}

export function findComparison(pairs: SchoolComparison[], a: string, b: string) {
  return pairs.find(pair => includesCandidate(pair, a) && includesCandidate(pair, b));
}

export function orientComparison(saved: SchoolComparison | undefined, a: string, b: string): SchoolComparison {
  if (!saved) return { left: newSide(a), right: newSide(b) };
  return saved.left.candidateId === a ? saved : { left: saved.right, right: saved.left };
}

export function hasNotes(pair: SchoolComparison) {
  return [pair.left, pair.right].some(side =>
    [side.student, side.guardian].some(notes => [notes.commute, notes.learning, notes.questions].some(value => value.trim())),
  );
}

export function validComparisonLinks(pairs: SchoolComparison[], candidates: UniversityCandidate[]) {
  const byId = new Map(candidates.map(candidate => [candidate.id, candidate]));
  const seen = new Set<string>();
  for (const pair of pairs) {
    const a = byId.get(pair.left.candidateId);
    const b = byId.get(pair.right.candidateId);
    if (!a || !b || !canCompare(a, b)) return false;
    const key = JSON.stringify([a.id, b.id].sort());
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
