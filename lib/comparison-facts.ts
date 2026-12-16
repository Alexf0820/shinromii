import type { UniversityCandidate } from "@/data/mockData";
import { highSchoolMaster, programsForSchool, programSources } from "@/lib/high-school-master";
import { findUniversityMasterById, universityMaster, universitySource } from "@/lib/university-master";
import { safeExternalUrl } from "@/lib/safe-external-url";

export function programName(candidate: UniversityCandidate) {
  return [candidate.studySchedule, candidate.faculty, candidate.department].filter(Boolean).join(" / ");
}

// Only a matched admissions document establishes a recruitment year. A directory
// or an academic organization chart only describes the edition of the data.
export function comparisonFacts(c: UniversityCandidate) {
  const year = c.masterAcademicYear;
  const checkedAt = c.masterCheckedAt;
  const saved = safeExternalUrl(c.masterSourceUrl);
  const unverified = { year, checkedAt, admission: false, url: undefined, title: "未確認" };
  if (c.schoolKind === "high-school") {
    const school = highSchoolMaster.schools.find(s => s.code === c.highSchoolCode && s.name === c.university);
    if (!school) return unverified;
    const program = programsForSchool(school.code).find(p =>
      (p.schedule ?? "") === (c.studySchedule ?? "") && (p.department ?? "") === c.faculty &&
      (p.course ?? "") === c.department && programSources[p.source].year === year &&
      programSources[p.source].url === saved,
    );
    if (program) return { year, checkedAt, admission: true, url: saved, title: "募集資料" };
    if (year !== highSchoolMaster.asOf.slice(0, 4) || (saved && saved !== highSchoolMaster.sourceUrl)) {
      return unverified;
    }
    return { ...unverified, url: highSchoolMaster.sourceUrl, title: "学校名簿" };
  }
  const university = findUniversityMasterById(c.universityMasterId ?? "");
  if (!university || university.name !== c.university) return unverified;
  const source = year === universityMaster.academicYear ? universityMaster : universitySource(university);
  if (source.academicYear !== year || (saved && saved !== source.sourceUrl)) return unverified;
  return { ...unverified, url: source.sourceUrl, title: source === universityMaster ? "全国大学一覧" : "学部の資料" };
}
