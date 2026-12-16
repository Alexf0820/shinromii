const assert = require("node:assert/strict");
const {runtime} = require("./security-test-runtime.cjs");

(async () => {
  const map = new Map();
  let full = false;
  const localStorage = {
    getItem: k => map.get(k) ?? null,
    setItem(k,v) { if (full && k === store.STORAGE_KEY) throw new Error("quota"); map.set(k,v); },
    removeItem: k => map.delete(k),
  };
  const {load} = runtime({window: {localStorage, sessionStorage:{getItem:()=>null}, dispatchEvent(){}}, CustomEvent:class{}});
  const store = load("@/lib/shinromii-storage");
  const {loadAutosaveHistory} = load("@/lib/shinromii-autosave");
  const {mergeRows,NotebookConflict} = load("@/lib/notebook-writes");
  const {reviewRows, withoutSelected, restoreHistory} = load("@/lib/notebook-care");
  const empty = store.buildDefaultStorage();
  for(const name of ["aiNotes","gradeRecords","openCampusEvents","qualifications","universityCandidates"]) {
    assert.equal(empty[name].length, 0, name);
  }
  const row = {id:"1", value:1}, newer={...row,value:3};
  assert.deepEqual(Array.from(mergeRows([], [row], [{id:"2"}])), [row,{id:"2"}]);
  assert.equal(mergeRows([row],[row],[newer])[0].value, 3);
  assert.throws(()=>mergeRows([row], [], [newer]),NotebookConflict);
  assert.throws(()=>mergeRows([row],[{...row,value:2}],[newer]),NotebookConflict);
  const old = {...empty, aiNotes:[{id:"ai-note-chatgpt-english",title:"editable"},{id:"mine"}]};
  assert.equal(reviewRows(old).length,1);
  assert.equal(withoutSelected(old,["ai-note-chatgpt-english"]).aiNotes[0].id,"mine");
  assert.throws(()=>withoutSelected(old,["mine"]));
  store.saveShinromiiStorage(empty);
  store.saveShinromiiStorage({...empty,setupCompleted:!empty.setupCompleted});
  const saved = new Map(map);
  const previous = loadAutosaveHistory()[0];
  assert.ok(previous);
  full = true;
  assert.throws(()=>store.saveShinromiiStorage(empty));
  assert.deepEqual(map,saved);
  full = false;
  await restoreHistory(previous,empty);
  await assert.rejects(restoreHistory(previous,empty),NotebookConflict);
  map.set(store.STORAGE_KEY,"{incomplete");
  assert.throws(()=>store.saveShinromiiStorage(empty));
  assert.equal(map.get(store.STORAGE_KEY),"{incomplete");
  console.log("PASS notebook: empty, merge, conflict, manual review, quota rollback, stale undo, unreadable data");
})().catch(e=>{console.error(e);process.exitCode=1;});
