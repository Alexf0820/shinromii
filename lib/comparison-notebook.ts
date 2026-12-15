import type { UniversityCandidate } from "@/data/mockData";
import { assertUnchanged, NotebookConflict, writeNotebook } from "@/lib/notebook-writes";
import { canCompare, findComparison, hasNotes, type SchoolComparison } from "@/lib/school-comparison";
import { saveShinromiiStorage } from "@/lib/shinromii-storage";

export function writeComparison(
  left: UniversityCandidate,
  right: UniversityCandidate,
  previous: SchoolComparison | undefined,
  next: SchoolComparison | null,
) {
  return writeNotebook(current => {
    const pairs = current.schoolComparisons ?? [];
    if (!canCompare(left, right)) throw new NotebookConflict("同じ学校種の異なる2校を選んでください。");
    for (const candidate of [left, right]) {
      assertUnchanged(candidate, current.universityCandidates.find(item => item.id === candidate.id));
    }
    const saved = findComparison(pairs, left.id, right.id);
    assertUnchanged(previous, saved);
    if (next && (next.left.candidateId !== left.id || next.right.candidateId !== right.id || !hasNotes(next))) {
      throw new NotebookConflict("2校を確認し、メモを1つ以上入力してください。");
    }
    const remaining = pairs.filter(pair => pair !== saved);
    const schoolComparisons = next ? [next, ...remaining] : remaining;
    saveShinromiiStorage({ ...current, schoolComparisons });
    return schoolComparisons;
  });
}
