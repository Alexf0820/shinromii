const assert = require("node:assert/strict");
const {runtime} = require("./security-test-runtime.cjs");
(async () => {
  const {load} = runtime({atob,btoa});
  const {lockBackup,unlockBackup,isLockedBackup} = load("@/lib/private-backup");
  const {familySummary} = load("@/lib/family-summary");
  const source={profile:{name:"private user data"},aiNotes:[{title:"題",summary:"要約",body:"private user data"}],
    universityCandidates:[{university:"テスト校",memo:"private user data"}]};
  assert.equal(familySummary(source,[]),"");
  assert.doesNotMatch(familySummary(source,["schools"]),/private user data|要約/);
  assert.doesNotMatch(familySummary(source,["notes"]),/private user data|テスト校/);
  assert.match(familySummary(source,["notes"]),/要約/);
  const text=JSON.stringify(source), pass="this is a synthetic passphrase";
  await assert.rejects(lockBackup(text, "abcdefg"), /8〜256/);
  await assert.rejects(lockBackup(text, "  abcdefg  "));
  await assert.rejects(lockBackup(text, "a".repeat(257)));
  await assert.rejects(lockBackup(text, "🍏".repeat(7)));
  for (const word of ["abcde123", "仮の合言葉です。", "a".repeat(256), "  long phrase with spaces  "]) {
    const saved = await lockBackup(text, word);
    assert.equal(await unlockBackup(saved, word), text);
  }
  const file = await lockBackup(text,pass);
  assert.ok(isLockedBackup(file));
  assert.notEqual(file,await lockBackup(text,pass));
  assert.ok(!file.includes(pass) && !file.includes("private user data"));
  assert.equal(await unlockBackup(file,pass),text);
  await assert.rejects(unlockBackup(file,pass+"?"));
  const damaged=JSON.parse(file);
  damaged.data=(damaged.data[0]==="A"?"B":"A")+damaged.data.slice(1);
  await assert.rejects(unlockBackup(JSON.stringify(damaged),pass));
  console.log("PASS optional encrypted export: round trip, randomness, wrong password, altered file, family field allowlist");
})().catch(e=>{console.error(e);process.exitCode=1;});
