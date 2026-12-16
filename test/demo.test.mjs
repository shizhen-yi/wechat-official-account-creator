import {test} from "node:test";
import assert from "node:assert/strict";
import {check} from "../scripts/check.mjs";
import {loadExample,readFixed,sha} from "../scripts/files.mjs";
import {review, reviewSample, rehearse} from "../scripts/review.mjs";
import {paragraphs} from "../scripts/markdown.mjs";
import {render} from "../scripts/render.mjs";

test("static HTML matches preflight and all five scenarios",async()=>{
  const result=await check();
  assert.equal(result.scenes,5);
  assert.equal(result.disabled,14);
});
test("the text and both pictures are bound into the generated review",async()=>{
  const m=await review();
  const html=render(m);
  for(const asset of ["cover.png","photo.png"]) assert.ok(html.includes(m.files[asset].toString("base64")));
  assert.ok(html.includes("<mark>"+m.report.quote+"</mark>"));
  assert.equal(m.report.quoteParagraph,7);
  assert.ok(html.includes("需人工复核"));
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,id] of html.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(id));
});
test("removing mandatory sentence or photograph is a hard stop",async()=>{
  const files=await loadExample();
  assert.throws(()=>reviewSample(files,"lost-quote"),{code:"QUALITY_GATE_FAILED"});
  assert.throws(()=>reviewSample(files,"missing-photo"),{code:"MISSING_ASSET"});
  const broken={...files,"cover.png":Buffer.from("bad png")};
  assert.throws(()=>reviewSample(broken),{code:"BAD_IMAGE"});
  for(const key of ["photo.png","cover.png"]){
    const copy={...files};delete copy[key];
    assert.throws(()=>reviewSample(copy),{code:"MISSING_ASSET"});
  }
});
test("changing simulation state cannot change or save any manuscript",async()=>{
  const normal=await review(), d=await review("duplicate"), s=await review("decline");
  assert.equal(normal.report.contentId,d.report.contentId);
  assert.equal(s.report.contentId,d.report.contentId);
  assert.equal(s.report.simulatedReceipts,0);
  for(const model of [normal,d,s]) {
    assert.equal(model.report.broadcasts+model.report.liveDrafts+model.report.publications+model.report.externalRequests,0);
    assert.match(render(model),new RegExp('id="'+model.report.scenario+'" checked'));
  }
  assert.deepEqual(rehearse(["save","save","decline","save"]),{attempts:2,simulatedReceipts:1,stopped:true,externalRequests:0});
  assert.throws(()=>rehearse(["publish"]),{code:"INVALID_ARGUMENT"});
});
test("an apparent quote only in the title or image is insufficient",async()=>{
  const files=await loadExample(),quote=JSON.parse(files["brief.json"]).mustKeepVerbatim[0];
  const md=files["article.md"].toString().replace(quote,"").replaceAll("等一块石头过河",quote).replace("![","!["+quote);
  assert.throws(()=>reviewSample({...files,"article.md":Buffer.from(md)}),{code:"QUALITY_GATE_FAILED"});
});
test("privacy exclusions are checked literally and never presented as final approval",async()=>{
  const files=await loadExample();
  const text=files["article.md"].toString()+"\n\n具体地点";
  assert.throws(()=>reviewSample({...files,"article.md":Buffer.from(text)}),{code:"QUALITY_GATE_FAILED"});
});
test("only the two local image roles and a strict subset of plain Markdown are permitted",async()=>{
  const raw=(await readFixed("examples/life-story/article.md")).toString();
  for(const ref of ["../other.png","//external.invalid/a.png","%2e%2e/other","data:blank","/a.png","x.gif","./cover.png"]) {
    assert.throws(()=>paragraphs(raw.replace("./photo.png",ref)),{code:"UNSAFE_INPUT"});
  }
  for(const addition of ["<script>","<form>","[link](x)","![ref][id]","javascript:","<img src=x>"]) {
    assert.throws(()=>paragraphs(raw+"\n\n"+addition),{code:"UNSAFE_INPUT"});
  }
  assert.throws(()=>paragraphs(raw.replace("./cover.png","./photo.png")),{code:"UNSAFE_INPUT"});
});
test("output is stable without clocks, paths, accounts or runtime identifiers",async()=>{
  const m=await review();
  assert.equal(sha(render(m)),sha(render(await review())));
  assert.equal(render(m).includes(process.cwd()),false);
  assert.equal(JSON.stringify(m.report).includes(process.cwd()),false);
});
