import test from "node:test";
import assert from "node:assert/strict";
import {memory,fixture} from "../test-doubles/rehearsal.mjs";
const intents=s=>s.calls.filter(c=>c.kind==="intent").length;
const blocked=(r,route)=>assert.throws(()=>r.submit(route,r.approve(route),"accepted"),{code:"TARGET_LOCKED"});

test("an account mismatch stops even with the original alias",()=>{
  const r=fixture(),p=r.approve("article");
  r.change({identity:"sample-B"});
  assert.throws(()=>r.submit("article",p,"timeout"),{code:"UNVERIFIED"});
  r.change({boundIdentity:"sample-B"});
  assert.throws(()=>r.submit("article",p,"timeout"),{code:"STALE"});
});
test("refused, expired, replayed and wrong-route permits cannot authorize",()=>{
  const r=fixture(),p=r.approve("article");
  assert.throws(()=>r.submit("followers",p,"accepted"),{code:"STALE"});
  assert.throws(()=>r.submit("article",p,"accepted",60),{code:"STALE"});
  const c=r.approve("followers");r.refuse();
  assert.throws(()=>r.submit("followers",c,"accepted"),{code:"STALE"});
  const v=r.approve("article");r.submit("article",v,"refused");
  assert.throws(()=>r.submit("article",v,"accepted"),{code:"STALE"});
});
test("every reviewed input change invalidates old approval even after undo",()=>{
  for(const patch of [{text:"edited"},{alias:"second"},{cover:"pine"},{assets:["pine"]},{target:"page-2"},{theme:"ink"},{remoteRevision:2}]){
    const r=fixture(),p=r.approve("article");
    r.change(patch);
    assert.throws(()=>r.submit("article",p,"accepted"),{code:"STALE"});
  }
  const r=fixture(),p=r.approve("article");r.change({theme:"ink"});r.change({theme:"pine"});
  assert.throws(()=>r.submit("article",p,"accepted"),{code:"STALE"});
  r.change({group:["first","unreviewed"]});
  assert.throws(()=>r.approve("article"),{code:"WHOLE_GROUP_REQUIRED"});
});
for(const route of ["article","followers"])for(const result of ["timeout","admin","ambiguous","crash"]){
  test("no second intent or route switch after "+result+" / "+route,()=>{
    const s=memory(),r=fixture(s),second=fixture(s);
    const p=second.approve(route);
    const op=r.submit(route,r.approve(route),result);
    assert.throws(()=>second.submit(route,p,"accepted"),{code:"TARGET_LOCKED"});
    const restored=JSON.parse(JSON.stringify(s)),reboot=fixture(restored);
    reboot.change({text:"revised",remoteRevision:2});
    blocked(reboot,"followers");blocked(reboot,"article");
    if(op.job){
      assert.equal(reboot.resume(op.id,"pending").job,op.job);
      assert.equal(reboot.resume(op.id,"unknown-response").state,"unknown");
      blocked(reboot,route);
      assert.equal(reboot.resume(op.id,"done").state,"completed");
      assert.equal(reboot.resume(op.id,"done").state,"completed");
      assert.equal(restored.calls.filter(x=>x.kind==="lookup").length,3);
    }else assert.throws(()=>reboot.resume(op.id,"done"),{code:"MANUAL_INSPECTION"});
    blocked(reboot,"article");blocked(reboot,"followers");
    assert.equal(intents(restored),result==="crash"?0:1);
  });
}
test("failed reservation prevents an intent and a changed identity cannot recover another job",()=>{
  const store=memory(),r=fixture(store);
  assert.throws(()=>r.submit("article",r.approve("article"),"disk-error"),{code:"NO_RECORD"});
  assert.equal(intents(store),0);
  const op=r.submit("article",r.approve("article"),"timeout");
  r.change({identity:"sample-B",boundIdentity:"sample-B"});
  assert.throws(()=>r.resume(op.id,"done"),{code:"WRONG_IDENTITY"});
  assert.equal(store.calls.length,1);
});
