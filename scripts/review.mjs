import {evaluateContent} from "../skills/wechat-official-account-creator/scripts/content-quality.mjs";
import {paragraphs} from "./markdown.mjs";
import {CASES, invalid, OfflineError} from "./guards.mjs";
import {loadExample,sha} from "./files.mjs";

// No adapter injection, account or publication transitions exist in this rehearsal.
export function rehearse(events) {
  const records = new Set();
  let attempts=0, stopped=false;
  for (const event of events) {
    if(stopped) break;
    if(event==="decline") { stopped=true; break; }
    if(event!=="save") invalid();
    attempts++;
    records.add("example-1");
  }
  return {attempts, simulatedReceipts:records.size, stopped, externalRequests:0};
}
export function reviewSample(files,scenario="preview") {
  if(!CASES.includes(scenario)) invalid();
  const brief=JSON.parse(files["brief.json"]);
  const notes=JSON.parse(files["notes.json"]);
  let text=files["article.md"].toString("utf8");
  const quote=brief.mustKeepVerbatim[0];
  if(scenario==="lost-quote") text=text.replace(quote,"");
  const {data,blocks}=paragraphs(text);
  const quality=evaluateContent({markdown:text,brief});
  if (!quality.success) throw new OfflineError("QUALITY_GATE_FAILED",
    quality.errors.some(e=>e.name.startsWith("mustKeep:")) ? "正文缺少必留原话「"+quote+"」，请恢复原句。" : "文章未通过简报检查，需人工复核。");
  if(!notes.note.includes(quote)) throw new OfflineError("NOTE_MISMATCH","请检查原话与简报。");
  for (const name of ["cover.png","photo.png"]) {
    const bytes=files[name];
    if(!bytes || name==="photo.png" && scenario==="missing-photo")
      throw new OfflineError("MISSING_ASSET","缺少 "+name+"，请补回随包插画后重试。");
    if (bytes.length<33 || bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a" ||
        bytes.readUInt32BE(16)!==960 || bytes.readUInt32BE(20)!==(name==="cover.png"?438:552))
      throw new OfflineError("BAD_IMAGE","插画尺寸或格式不符合预期。");
  }
  const cases={
    preview:rehearse([]),
    duplicate:rehearse(["save","save"]),
    decline:rehearse(["decline"])
  };
  const report={
    mode:"offline", scenario, title:data.title, checks:quality.checks.length, warnings:quality.warnings.length,
    quote, quoteParagraph:blocks.filter(b=>b.text).findIndex(b=>b.text.includes(quote))+1,
    keywords:brief.viewpointKeywords, images:2, manualReview:["图片隐私","观点语义","来源和授权"],
    contentId:sha(JSON.stringify(Object.keys(files).sort().map(k=>[k,sha(files[k])]))),
    ...cases[scenario], liveDrafts:0, publications:0, broadcasts:0,
    result:scenario==="decline"?"已拒绝发布，流程停止":scenario==="duplicate"?"演练保存两次，仅一份模拟回执":"已停在本地预览"
  };
  return {report, data, blocks, cases, notes, brief, files};
}
export async function review(scenario="preview") {
  if(!CASES.includes(scenario)) invalid();
  return reviewSample(await loadExample(scenario==="missing-photo"),scenario);
}
