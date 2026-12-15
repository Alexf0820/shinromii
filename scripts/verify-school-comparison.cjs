const assert = require("node:assert/strict");
const { runtime } = require("./security-test-runtime.cjs");

async function run() {
  const local = new Map();
  const session = new Map();
  let writes = 0;
  let refuse = false;
  const window = {
    localStorage: {
      getItem: key => local.get(key) ?? null,
      setItem(key, value) {
        if (refuse && key === store.STORAGE_KEY) throw new Error("quota");
        local.set(key, value);
      },
      removeItem: key => local.delete(key),
    },
    sessionStorage: {
      getItem: key => session.get(key) ?? null,
      setItem(key, value) { session.set(key, value); writes++; },
    },
    dispatchEvent() {},
  };
  const { load } = runtime({ window, CustomEvent: class {} });
  const store = load("@/lib/shinromii-storage");
  const { createUniversityCandidateDraft } = load("@/lib/university-draft");
  const { highSchoolDraft } = load("@/lib/high-school-master");
  const { canCompare, orientComparison } = load("@/lib/school-comparison");
  const { comparisonFacts } = load("@/lib/comparison-facts");
  const { writeComparison } = load("@/lib/comparison-notebook");
  const { markComparisonVisit } = load("@/lib/comparison-visit");
  const { familySummary } = load("@/lib/family-summary");
  const { buildShinromiiBackup, parseShinromiiBackupJson } = load("@/lib/shinromii-backup");
  const first = createUniversityCandidateDraft({ university: "架空あおば大学", faculty: "実習学部" });
  const second = createUniversityCandidateDraft({ university: "架空みなと大学" });
  const high = highSchoolDraft("東京都立架空高等学校");
  assert.equal(canCompare(first, first), false);
  assert.equal(canCompare(first, { ...second, university: "架空 あおば大学" }), false);
  assert.equal(canCompare({ ...first, universityMasterId: "a" }, { ...second, universityMasterId: "a" }), false);
  assert.equal(canCompare(first, high), false);
  assert.equal(canCompare(high, { ...high, id: "x", university: "都立架空高校", studySchedule: "定時制" }), false);
  assert.equal(comparisonFacts({ ...first, masterAcademicYear: "2025" }).admission, false);
  assert.equal(comparisonFacts({ ...high, masterSourceUrl: "javascript:noop" }).url, undefined);

  // Separate directory editions from recruitment years, without using live schools or changing the catalog.
  const roster = { name: "都立架空高校", code: "test-high" };
  const directory = "https://example.org/schools";
  const source = { year: "2027", url: "https://example.org/enroll", checkedAt: "2026-10-08" };
  const program = { source: "guide", schedule: "全日制", department: "工芸科", course: "造形" };
  const { comparisonFacts: facts } = runtime({}, {
    "@/lib/high-school-master": {
      highSchoolMaster: { schools: [roster], asOf: "2026-05-01", sourceUrl: directory },
      programsForSchool: () => [program], programSources: { guide: source },
    },
  }).load("@/lib/comparison-facts");
  const known = { ...high, university: roster.name, highSchoolCode: roster.code, masterAcademicYear: "2026",
    masterSourceUrl: directory, masterCheckedAt: "2026-05-10" };
  assert.equal(facts(known).admission, false);
  assert.equal(facts(known).url, directory);
  const recruitment = { ...known, studySchedule: program.schedule, faculty: program.department,
    department: program.course, masterSourceUrl: source.url, masterAcademicYear: source.year, masterCheckedAt: source.checkedAt };
  assert.equal(facts(recruitment).admission, true);
  assert.equal(facts(recruitment).checkedAt, source.checkedAt);
  assert.equal(facts(recruitment).url, source.url);
  assert.equal(facts({ ...recruitment, masterAcademicYear: "2025" }).url, undefined);
  assert.equal(facts({ ...recruitment, department: "別コース" }).admission, false);
  assert.equal(facts({ ...recruitment, masterSourceUrl: "https://example.org/elsewhere" }).url, undefined);

  store.saveUniversityCandidates([first, second]);
  const [a, b] = store.loadShinromiiStorage().universityCandidates;
  const pair = orientComparison(undefined, a.id, b.id);
  await assert.rejects(writeComparison(a, b, undefined, pair));
  pair.left.student.commute = "秘密の通学メモ";
  pair.right.guardian.questions = "保護者の質問";
  const before = new Map(local);
  refuse = true;
  await assert.rejects(writeComparison(a, b, undefined, pair));
  assert.deepEqual(local, before);
  refuse = false;
  await writeComparison(a, b, undefined, pair);
  const stored = store.loadShinromiiStorage();
  const reversed = orientComparison(stored.schoolComparisons[0], b.id, a.id);
  assert.equal(reversed.right.student.commute, pair.left.student.commute);
  assert.equal(reversed.left.guardian.questions, pair.right.guardian.questions);
  assert.doesNotMatch(familySummary(stored, ["schools", "notes"]), /秘密|保護者の質問/);
  const backup = buildShinromiiBackup(stored);
  const restored = parseShinromiiBackupJson(JSON.stringify(backup));
  assert.equal(restored.storage.schoolComparisons[0].left.student.commute, pair.left.student.commute);
  backup.data.schoolComparisons.push(reversed);
  assert.equal(parseShinromiiBackupJson(JSON.stringify(backup)).ok, false);
  await assert.rejects(writeComparison(b, a, undefined, reversed));
  reversed.right.student.learning = "追加";
  await writeComparison(b, a, pair, reversed);
  await assert.rejects(writeComparison(a, b, pair, null));
  await writeComparison(b, a, reversed, null);
  assert.equal(store.loadShinromiiStorage().schoolComparisons, undefined);
  assert.equal(store.loadShinromiiStorage().universityCandidates.length, 2);

  markComparisonVisit("save");
  assert.equal(writes, 0);
  for (const action of ["start", "save", "reopen", "edit"]) {
    markComparisonVisit(action);
    markComparisonVisit(action);
  }
  assert.equal(writes, 4);
  assert.deepEqual(JSON.parse([...session.values()][0]), { start: true, save: true, reopen: true, edit: true });
  console.log("PASS school comparison: duplicate/stage, source, quota, reversed pair, conflict, backup, summary, delete, visit deduplication");
}

run().catch(error => { console.error(error); process.exitCode = 1; });
