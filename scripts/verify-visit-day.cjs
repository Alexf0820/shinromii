const assert = require("node:assert/strict");
const { runtime } = require("./security-test-runtime.cjs");

async function run() {
  const local = new Map();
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
    sessionStorage: { getItem: () => null },
    dispatchEvent() {},
  };
  const { load } = runtime({ window, CustomEvent: class {} });
  const store = load("@/lib/shinromii-storage");
  const { createUniversityCandidateDraft: candidate } = load("@/lib/university-draft");
  const { orientComparison } = load("@/lib/school-comparison");
  const { schoolKey, schoolLabel, programName, candidateForVisit, visitsForCandidate, notesForCandidate,
    questionsForVisit, questionCountForVisit } = load("@/lib/school-links");
  const { buildOpenCampusEventFromForm: buildVisit, createEmptyEventForm } = load("@/lib/oc-form");
  const { familySummary } = load("@/lib/family-summary");
  const { buildShinromiiBackup, parseShinromiiBackupJson } = load("@/lib/shinromii-backup");

  const a = candidate({ university: "架空あおば大学", faculty: "実習学部" });
  const b = candidate({ university: "架空みなと大学" });
  const c = candidate({ university: "架空もり大学" });
  const other = candidate({ university: a.university, faculty: "文芸学部" });
  const high = { ...a, schoolKind: "high-school", university: "東京都立架空高等学校", faculty: "工芸科", studySchedule: "全日制" };
  assert.equal(schoolKey(a), schoolKey(other));
  assert.notEqual(schoolKey(a), schoolKey({ ...a, schoolKind: "high-school" }));
  assert.equal(schoolKey(high), schoolKey({ ...high, university: "都立架空高校" }));
  assert.equal(notesForCandidate(a, [a, other, b].map(item => ({ relatedSchool: schoolLabel(item) }))).length, 1);

  const form = { ...createEmptyEventForm(), university: a.university, facultyDepartment: programName(a) };
  const first = buildVisit(form);
  const second = buildVisit({ ...form, id: "second-visit" });
  assert.equal(visitsForCandidate(other, [first]).length, 0);
  const evening = { ...first, university: "都立架空高校", facultyDepartment: "定時制 / 工芸科" };
  assert.equal(candidateForVisit(evening, [high]), undefined);
  assert.equal(candidateForVisit({ ...evening, facultyDepartment: programName(high) }, [high]), high);

  const ab = orientComparison(undefined, a.id, b.id);
  const ca = orientComparison(undefined, c.id, a.id);
  ab.left.student.questions = " 実習の時間は？ \r\n\n実習の時間は？";
  ab.left.guardian.questions = "実習の時間は？";
  ab.right.student.questions = "他校の質問";
  ca.right.student.questions = "実習の時間は？\n教材は？";
  store.saveUniversityCandidates([a, b, c, other]);
  store.saveOpenCampusEvents([first, second]);
  store.saveShinromiiStorage({ ...store.loadShinromiiStorage(), schoolComparisons: [ab, ca] });
  const data = store.loadShinromiiStorage();
  const visit = data.openCampusEvents[0];
  assert.equal(parseShinromiiBackupJson(JSON.stringify(buildShinromiiBackup(data))).ok, true);
  assert.equal(questionCountForVisit({ ...visit, facultyDepartment: "" }, data), 0);
  assert.equal(questionCountForVisit({ ...visit, facultyDepartment: programName(other) }, data), 0);
  const { rows, fromComparison } = questionsForVisit(visit, data);
  assert.equal(fromComparison.size, 3);
  assert.deepEqual(Array.from(rows, row => row.role + row.question).sort(),
    ["guardian実習の時間は？", "student実習の時間は？", "student教材は？"]);

  const { writeVisitQuestions } = load("@/lib/visit-notebook");
  const answer = { role: "student", question: "実習の時間は？", checked: true, answer: "非公開の回答" };
  const before = new Map(local);
  refuse = true;
  await assert.rejects(writeVisitQuestions(visit, [answer]));
  assert.deepEqual(local, before);
  refuse = false;
  const saved = await writeVisitQuestions(visit, [answer]);
  assert.equal(buildVisit({ ...form, eventName: "説明会" }, saved).visitQuestions[0].answer, answer.answer);
  const current = store.loadShinromiiStorage();
  const [one, two] = current.openCampusEvents;
  const merged = questionsForVisit(one, current).rows;
  assert.equal(merged.length, 3);
  assert.equal(merged.find(row => row.checked).answer, answer.answer);
  const guardian = merged.find(row => row.role === "guardian");
  assert.equal(guardian.checked, false);
  assert.equal(guardian.answer, "");
  assert.ok(questionsForVisit(two, current).rows.every(row => !row.checked && !row.answer));
  assert.equal(current.schoolComparisons[0].left.student.questions, ab.left.student.questions);
  assert.doesNotMatch(familySummary(current, ["schools", "visits", "notes"]), /非公開|実習の時間/);

  const backup = buildShinromiiBackup(current);
  const restore = () => parseShinromiiBackupJson(JSON.stringify(backup));
  assert.equal(restore().storage.openCampusEvents[0].visitQuestions[0].answer, answer.answer);
  for (const bad of [{ role: "other" }, { question: "  " }, { answer: 1 }, { checked: "yes" }]) {
    backup.data.openCampusEvents[0].visitQuestions = [{ ...answer, ...bad }];
    assert.equal(restore().ok, false);
  }
  backup.data.openCampusEvents[0].visitQuestions = [answer, { ...answer, question: " " + answer.question }];
  assert.equal(restore().ok, false);

  await assert.rejects(writeVisitQuestions(visit, []), /別のタブ/);
  assert.equal(store.loadShinromiiStorage().openCampusEvents[0].visitQuestions[0].answer, answer.answer);
  const changedElsewhere = { ...two, dayMemo: "別タブで編集した見学" };
  store.saveOpenCampusEvents([saved, changedElsewhere]);
  await writeVisitQuestions(saved, []);
  assert.equal(store.loadShinromiiStorage().openCampusEvents[1].dayMemo, changedElsewhere.dayMemo);
  assert.equal(store.loadShinromiiStorage().openCampusEvents[0].visitQuestions?.length ?? 0, 0);
  store.saveOpenCampusEvents([changedElsewhere]);
  await assert.rejects(writeVisitQuestions(saved, [answer]), /別のタブ/);
  assert.equal(store.loadShinromiiStorage().openCampusEvents.length, 1);
  console.log("PASS visit day: school and program, role and visit isolation, quota, edit, privacy, backup, stale writes");
}

run().catch(error => { console.error(error); process.exitCode = 1; });
