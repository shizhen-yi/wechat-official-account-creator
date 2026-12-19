import test from "node:test";
import assert from "node:assert/strict";
import {inspectQuote} from "../scripts/quote.mjs";
import {audit, empty, insertionCandidates} from "../studio/core.mjs";
import {evaluateContent} from "../skills/wechat-official-account-creator/scripts/content-quality.mjs";

const heading = "---\ntitle: Notes\nsummary: Review\n---\n" +
  "This note records the original text so the editor can check the wording before releasing the final draft.\n";
for (const [text, quote, review] of [
  ["A reminder was sent.", "mind", true],
  ["A portal opens.", "port", true],
  ["The route is NOT open.", "open", true],
  ["The route isn’t open.", "open", true],
  ["The route is not open.", "not open", false],
  ["The note mentions a knot here.", "here", false],
  ["It was not. Open another file.", "Open", false],
  ["改期后并非免费。", "免费", true],
  ["该版本未启用。", "启用", true],
  ["该版本未启用。", "未启用", false],
  ["先核对文件A再继续。", "文件A", false],
  ["The café closes.", "café", false],
  ["The cafe\u0301 closes.", "cafe", true],
  ["is free, was not free", "free", true],
  ["not free but later free", "free", true],
]) test("review the literal quote "+quote+" in "+text, () => {
  const form = {...empty(), title:"Notes", body:text, quote};
  const a = audit(form);
  const r = evaluateContent({
    markdown:heading+text, brief:{thesis:"Check", audience:"Editor", mustKeepVerbatim:[quote]}
  });
  assert.equal(a.ok, true);
  assert.equal(r.success, true);
  assert.equal(r.status, review ? "needs_review" : "passed");
  for (const result of [a,r]) {
    assert.equal(result.warnings.filter(w => w.code === "QUOTE_CONTEXT").length, Number(review));
  }
  assert.deepEqual(insertionCandidates(text, quote), []);
  assert.equal(form.body, text);
});

test("the warning can point to a later paragraph, including styled text", () => {
  const body = "open today\n门店状态为 not **open**";
  const r = audit({...empty(), title:"Note", body, quote:"open"});
  assert.equal(r.matches[0].index, 0);
  assert.equal(r.warnings.find(w=>w.code==="QUOTE_CONTEXT").at.start, body.indexOf("门"));
});

test("a context warning must not erase a numeric warning or a missing quote", () => {
  const body = "−5 days, not 5 days";
  const hit = inspectQuote(body, "5 days");
  assert.equal(hit.review, body.lastIndexOf("5"));
  assert.equal(hit.partial, 1);
  const r = evaluateContent({
    markdown:heading+body,
    brief:{thesis:"Check", audience:"Editor", mustKeepVerbatim:["5 days","7 weeks"]}
  });
  assert.equal(r.success, false);
  assert.equal(r.status, "needs_revision");
  assert.equal(r.warnings.filter(w=>w.name==="mustKeep:5 days").length, 2);
});
