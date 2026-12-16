// Never call the real relay or read deployment settings.
const assert = require("node:assert/strict");
const {runtime} = require("./security-test-runtime.cjs");
(async () => {
  const origin="https://contact-hub-sandy.vercel.app";
  const env={CONTACT_HUB_URL:origin,CONTACT_HUB_SHINROMII_SECRET:"only-for-local-contract-test",
    VERCEL_ENV:"production",CONTACT_HUB_VERCEL_PROTECTION_BYPASS:"not-for-production"};
  const success={ok:true,id:crypto.randomUUID()};
  let result, sent=0, last;
  const {load}=runtime({process:{env},fetch:async(url,options)=>{
    sent++;
    last={url,...options};
    return result;
  }});
  const route=load("@/app/api/contact/route");
  const send=async (message="テスト")=>route.POST(new Request("https://example.test/api/contact",{
    method:"POST",headers:{"content-type":"application/json","x-vercel-forwarded-for":"192.0.2.3"},
    body:JSON.stringify({name:"仮",email:"test@example.invalid",subject:"確認",message}),
  }));
  assert.equal((await send("あ".repeat(6000))).status,422);
  env.CONTACT_HUB_URL="https://example.invalid";
  assert.equal((await send()).status,503);
  assert.equal(sent,0);
  env.CONTACT_HUB_URL=origin;
  for(const [response,status] of [
    [Response.json(success,{status:201}),201],
    [Response.json(success,{status:200}),502],
    [Response.json({ok:true},{status:201}),502],
    [Response.json({...success,extra:"a".repeat(2049)},{status:201}),502],
    [new Response("error",{status:429}),429],
  ]) {
    result=response;
    const reply=await send();
    assert.equal(reply.status,status);
    assert.equal(reply.headers.get("cache-control"),"no-store");
    assert.ok(!(await reply.text()).includes(success.id));
    assert.equal(last.url,origin+"/api/v1/inquiries");
    assert.equal(last.redirect,"error");
    assert.equal(last.headers["x-vercel-protection-bypass"],undefined);
    assert.equal(last.headers["x-contact-visitor-proof"].length,64);
    assert.ok(!JSON.stringify(last).includes("192.0.2.3"));
  }
  console.log("PASS inquiry: mocked destination, byte budget, proof, no redirects, receipt checks, limits and privacy");
})().catch(e=>{console.error(e);process.exitCode=1;});
