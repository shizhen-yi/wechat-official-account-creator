import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash} from "node:crypto";
import {readFixed,loadExample} from "../scripts/files.mjs";
import {studio} from "../scripts/studio.mjs";
import {raster} from "../studio/media.mjs";
import {empty,importText,imageKey,audit,article,plainText,finished,insertionCandidates} from "../studio/core.mjs";
import {packaged} from "../scripts/allowed.mjs";

const doc=()=>({...empty(),title:"木船",body:"## 小河\n\n**没有催促**，我在看他造船。\n\n> 他又试了一次。"});
test("self-contained editor exactly reproduces, with digest-only script and style",async()=>{
  const html=await studio();
  assert.equal(html,(await readFixed("index.html")).toString());
  for(const tag of ["script","style"]){
    const body=html.split("<"+tag+">")[1].split("</"+tag+">")[0];
    assert.ok(html.includes("'sha256-"+createHash("sha256").update(body).digest("base64")+"'"));
  }
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/navigator\.sendBeacon|localStorage|sessionStorage|indexedDB|XMLHttpRequest|new WebSocket|\bfetch\s*\(|<script src|node:child_process|readText\(|\/cgi-bin\/|window\.open/);
  assert.equal(packaged.some(s=>s.includes("test/")||s.includes("rehearsal")||s.includes("pipeline")),false);
});
test("blank, UTF-8 text and common Markdown front matter",()=>{
  assert.deepEqual(audit(empty()).issues.map(x=>x.code),["NO_TITLE","NO_BODY"]);
  assert.equal(importText("随笔").body,"随笔");
  const d=importText("\uFEFF---\r\ntitle: 木船\r\nauthor: 读者\r\ncoverImage: ./a.png\r\n---\r\n# 木船\r\n小河");
  assert.deepEqual([d.title,d.author,d.cover,d.body],["木船","读者","a.png","小河"]);
  assert.equal(importText("# 随笔\n正文").title,"随笔");
  for(const x of ["","\0","a".repeat(40001)])assert.throws(()=>importText(x));
});
test("verbatim text survives bold markup, headings and captions cannot replace it",()=>{
  const d={...doc(),quote:"没有催促，我在看他造船。",details:"小 河\n造船"};
  assert.equal(audit(d).matches.length,3);
  d.body="## 没有催促，我在看他造船。\n别的文字\n![没有催促，我在看他造船。](a.png)";
  assert.equal(audit(d).issues[0].code,"MISSING_TERM");
  assert.throws(()=>finished(d,true));
});
test("finds one exact in-place gap and refuses ambiguous repairs",()=>{
  const term="我想等他的石头过完河。";
  const body="前文\n\n我想等石头过完河。\n\n后文";
  assert.deepEqual(insertionCandidates(body,term).map(x=>[x.at,x.text]),[[7,"他的"]]);
  assert.deepEqual(insertionCandidates(body+"\n\n我想等石头过完河。",term),[]);
  assert.deepEqual(insertionCandidates("短文",term),[]);
  assert.deepEqual(insertionCandidates("我想等石头过完河。\n后文",term).map(x=>x.text),["他的"]);
  assert.deepEqual(insertionCandidates("我想等石头过\n完河。","我想等他的石头过完河。"),[]);
  assert.deepEqual(insertionCandidates("x", "a".repeat(241)),[]);
  const middleGap=insertionCandidates("甲乙丙己庚辛", "甲乙丙丁戊己庚辛");
  assert.deepEqual(middleGap.map(x=>[x.at,x.text]),[[3,"丁戊"]]);
});
test("repair stays inside plain prose and respects graphemes and selection offsets",()=>{
  const q="我想等他的石头过完河。",gap="我想等石头过完河。";
  for(const text of ["## "+gap,"!["+gap+"](a.png)","[看这里]("+gap+")","我想等他石头过河。","我想等她的石头过完河。"]){
    assert.deepEqual(insertionCandidates(text,q),[]);
  }
  assert.deepEqual(insertionCandidates("abcdef","abc\u0301def"),[]);
  assert.deepEqual(insertionCandidates("甲乙哈哈丙丁","甲乙哈哈哈丙丁"),[]);
  const quote="abcdefghijklmnop";
  for(let i=5;i<11;i++){
    const draft="图注\n> "+quote.slice(0,i)+quote.slice(i+1)+"\n后记";
    const [hit]=insertionCandidates(draft,quote);
    assert.equal(draft.slice(0,hit.at)+hit.text+draft.slice(hit.at),"图注\n> "+quote+"\n后记");
  }
});
test("ban covers titles, author, paragraph joins, bold text and captions",()=>{
  for(const part of [{title:"不 行"},{author:"不行"},{body:"不\n行"},{body:"**不**行"},{body:"回答\n![不行](a.png)"}]){
    assert.equal(audit({...doc(),ban:"不行",...part}).issues.some(x=>x.code==="BANNED"),true);
  }
});
test("privacy hint supplies offsets without propagating the value to status text",()=>{
  const d={...doc(),body:"电子邮件 test@example.invalid"};
  const a=audit(d); const w=a.warnings[0];
  assert.equal(w.code,"PRIVATE");
  assert.equal(d.body.slice(w.at.start,w.at.end),"test@example.invalid");
  assert.ok(!w.message.includes("@"));
  assert.throws(()=>finished(d,false));
});
test("protected English quotes can lose a word near either edge",()=>{
  for(const [draft,term] of [
    ["The light returns dawn.","The light returns before dawn."],
    ["Quiet  river flows.","Quiet ancient river flows."],
    ["Quiet river flows.","Quiet ancient river flows."],
    ["The bridge shines.","The ancient bridge shines."],
    ["The lantern keeps the signal visible.","The lantern keeps the quiet signal visible."]
  ]){
    const prefix="🌇 题记\n\n“",suffix="”\n另起一段。";
    const body=prefix+draft+suffix;
    const hits=insertionCandidates(body,term);
    assert.equal(hits.length,1,term);
    const [{at,text,before}]=hits;
    assert.equal(before,draft);
    assert.equal(body.slice(0,at)+text+body.slice(at),prefix+term+suffix);
    assert.deepEqual(insertionCandidates(body+" "+draft,term),[]);
    assert.deepEqual(insertionCandidates(body+"\n"+term,term),[]);
  }
});

test("a word gap still needs unique, exact evidence in unlinked prose",()=>{
  const term="Quiet ancient river flows.",draft="Quiet river flows.";
  for(const body of ["## "+draft,"!["+draft+"](img.png)","["+draft+"](url)",
    "Quiet broad river flows.","Quiet river.","Quite river flows.","Un"+draft,
    draft+"\n\nQuiet  river flows.",draft+"\u0301"]){
    assert.deepEqual(insertionCandidates(body,term),[],body);
  }
  assert.deepEqual(insertionCandidates("The river carries silver  .","The river carries silver reflections."),[]);
  assert.deepEqual(insertionCandidates("The very bright lantern glows.","The very very bright lantern glows."),[]);
  assert.deepEqual(insertionCandidates("Spring returns.","Spring Spring returns."),[]);
});

test("missing local assets point to exact source ranges, repair re-enables export",()=>{
  const d={...doc(),body:"图片\n![河面](./pics/a.png)"};
  const a=audit(d),x=a.issues[0];
  assert.equal(x.code,"MISSING_IMAGE");
  assert.equal(d.body.slice(x.at.start,x.at.end),"![河面](./pics/a.png)");
  assert.throws(()=>finished(d,true));
  d.images.push({key:"pics/a.png",src:"data:image/png;base64,QUJD"});
  assert.match(finished(d,true),/<figcaption>河面/);
});
test("no arbitrary external, absolute or traversal resources",()=>{
  for(const ref of ["//example.invalid/a.png","https://example.invalid/a.png","data:a","/a.png","../a.png","image.svg","a\\\\b.png","/x.gif","a%2fb.png","x/.env/a.png"]){
    assert.equal(imageKey(ref),"");
    const d={...doc(),body:"test\n![]("+ref+")"};
    assert.throws(()=>finished(d,true));
    assert.ok(!article(d,audit(d)).includes('src="'));
  }
});
test("final reader escapes raw markup and omits rules, unused images, private metadata and all interactive UI",()=>{
  const d={...doc(),title:"<script>sample</script>",body:"<img onload=sample>\n\n[caption](https://example.invalid)\n- 一段话",ban:"PRIVATE_SENTINEL",images:[{key:"a.png",src:"data:image/png;base64,QUJD"}]};
  const s=finished(d,true);
  assert.match(s,/&lt;script&gt;/);
  assert.doesNotMatch(s,/<script|<img |<button|<input|<a href|PRIVATE_SENTINEL|example\.invalid|QUJD/);
  assert.match(plainText(d,audit(d)),/caption/);
});
test("raster signature and pixel limits precede decoding",async()=>{
  const f=await loadExample(),b=f["cover.png"];
  const img=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
  assert.deepEqual(raster(img),{w:960,h:438,mime:"image/png"});
  new DataView(img).setUint32(16,40001);
  assert.throws(()=>raster(img));
  assert.throws(()=>raster(new TextEncoder().encode("<svg>"+" ".repeat(40)).buffer));
  assert.throws(()=>raster(new ArrayBuffer(9*1024*1024)));
});
test("rule and image counts are bounded; damaged gallery entries stop export",()=>{
  const d={...doc(),details:Array.from({length:25},(_,i)=>String(i)).join("\n")};
  assert.equal(audit(d).issues[0].code,"RULE_LIMIT");
  const x={...doc(),body:"正文\n"+"![](a.png)\n".repeat(18),images:[{key:"a.png",src:"data:image/png;base64,QUJD"}]};
  assert.throws(()=>finished(x,true));
  assert.equal((article(x,audit(x)).match(/<img/g)||[]).length,16);
  assert.throws(()=>finished({...doc(),cover:"x.png",images:[{key:"x.png",src:"file:unsafe"}]},true));
});
