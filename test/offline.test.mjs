import test from "node:test";
import assert from "node:assert/strict";
import * as legacy from "../skills/wechat-official-account-creator/scripts/wechat-pipeline.mjs";
import {parse} from "../scripts/guards.mjs";
import {readFixed} from "../scripts/files.mjs";
import {packaged} from "../scripts/allowed.mjs";
import {installSkill} from "../scripts/install-skill.mjs";
import {bootstrap} from "../scripts/bootstrap.mjs";

const blocked=["prepare","connect","drafts","draft-get","adopt-draft","draft","draft-update","publish-only",
  "publish-and-mass","resume-mass","resume-publish","reconcile-mass","audience","status","install","unknown"];
for(const action of blocked) test("reject legacy action before I/O: "+action,async()=>{
  assert.throws(()=>parse([action,"--test-mode"]),{code:"OFFLINE_ONLY"});
  await assert.rejects(legacy.execute({action}),{code:"OFFLINE_ONLY"});
  await assert.rejects(legacy.execute({action,testMode:true,account:"fictional"}),{code:"OFFLINE_ONLY"});
});
test("extra flags, paths and implicit online modes cannot expand the preview",async()=>{
  for(const args of [["demo","--render"],["demo","--file","local.md"],["demo","--case","typo"],["demo","--test-mode"],
    ["doctor","--config","private"],["quality","--account","other"],["demo","--case","preview","--force"]])
    assert.throws(()=>parse(args),{code:"INVALID_ARGUMENT"});
  assert.equal((await legacy.execute({action:"doctor"})).accountAccess,false);
  await assert.rejects(legacy.execute({action:"demo",projectRoot:"not-used"}),{code:"OFFLINE_ONLY"});
  await assert.rejects(legacy.execute({action:"demo",scenario:"publish-only"}),{code:"INVALID_ARGUMENT"});
});
test("historical exported adapters, bootstrap and installer are inert",()=>{
  for(const fn of [legacy.createWechatApi, legacy.prepareManifest, legacy.buildConfirmationToken, legacy.resolveConfig,installSkill,bootstrap])
    assert.throws(()=>fn({force:true}),{code:"OFFLINE_ONLY"});
  assert.equal(legacy.isValidPreviewRender({contentLength:10,title:"fake"}),false);
});
test("the reader has a closed file allowlist",async()=>{
  for(const name of ["../note",".env","./README.md","config/other","examples/life-story/../article.md","anything.json"])
    await assert.rejects(readFixed(name),{code:"UNSAFE_FILE"});
});
test("the entire distributed JS source graph uses only local code and limited built-ins",async()=>{
  for (const file of packaged.filter(name=>name.endsWith(".mjs"))) {
    const code=(await readFixed(file)).toString();
    for(const [,specifier] of code.matchAll(/(?:from\s+|import\()["']([^"']+)["']/g))
      assert.match(specifier,/^(?:\.{1,2}\/|node:(?:url|crypto|path|fs|assert\/strict)$)/);
    assert.doesNotMatch(code,/\bfetch\s*\(|process\.env|\beval\(|node:child_process|\bWebSocket\b|\bhomedir\b|\brequire\s*\(/);
  }
});
