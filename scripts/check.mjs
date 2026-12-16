#!/usr/bin/env node
import assert from "node:assert/strict";
import {cli,invalid,closed} from "./guards.mjs";
import {execute} from "./app.mjs";
import {readFixed,sha} from "./files.mjs";
import {review} from "./review.mjs";
import {render} from "./render.mjs";
import {isMain} from "./entry.mjs";

export async function check() {
  const editor=(await readFixed("index.html")).toString();
  assert.match(editor,/connect-src 'none'/);
  for (const tag of ["script","style"]) {
    const content=editor.split("<"+tag+">")[1].split("</"+tag+">")[0];
    assert.ok(editor.includes("'sha256-"+Buffer.from(sha(content),"hex").toString("base64")+"'"));
  }
  assert.doesNotMatch(editor,/XMLHttpRequest|localStorage|navigator\.sendBeacon|\bfetch\s*\(/);
  const m=await review();
  const html=render(m);
  assert.equal(m.report.checks,8);
  assert.equal(m.report.quoteParagraph,7);
  assert.equal(m.report.warnings,0);
  assert.equal(sha(html),sha(await readFixed("preview.html")));
  assert.match(html,/default-src 'none'/);
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<script|<form|<iframe|<object|<link|<base|@import|url\s*\(|https?:|\son\w+=/i);
  assert.equal(html.match(/src="data:image\/png;base64,/g)?.length,2);
  assert.equal(html.match(/id="kept"/g)?.length,1);
  assert.equal(html.match(/<h2 id="top">/g)?.length,1);
  await assert.rejects(review("lost-quote"),{code:"QUALITY_GATE_FAILED"});
  await assert.rejects(review("missing-photo"),{code:"MISSING_ASSET"});
  const d=await review("duplicate");
  assert.equal(d.report.attempts,2);
  assert.equal(d.report.simulatedReceipts,1);
  const stop=await review("decline");
  assert.equal(stop.report.stopped,true);
  for (const m of [d,stop]) assert.equal(m.report.externalRequests,0);
  const disabled=["connect","drafts","draft-get","draft","draft-update","adopt-draft","publish-only",
    "publish-and-mass","reconcile-mass","resume-publish","resume-mass","audience","status","prepare"];
  for(const action of disabled) await assert.rejects(execute({action}),{code:"OFFLINE_ONLY"});
  assert.throws(closed,{code:"OFFLINE_ONLY"});
  return {ok:true, editorSha256:sha(editor), mode:"offline", scenes:5, checks:m.report.checks, disabled:disabled.length, previewSha256:sha(html)};
}
if(isMain(import.meta.url)) await cli(async()=>{
  if(process.argv.length!==2)invalid();
  console.log(JSON.stringify(await check(),null,2));
});
