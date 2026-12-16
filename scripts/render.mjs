import {createHash} from "node:crypto";
import {styles} from "./styles.mjs";
import {reviewSample} from "./review.mjs";

const escape = value => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const image = (data,alt,w,h) => `<img width="${w}" height="${h}" alt="${escape(alt)}" src="data:image/png;base64,${data.toString("base64")}">`;

// Each negative example is evaluated with a fresh in-memory input. Nothing is written by this function.
function rejection(files,scenario) {
  try { reviewSample(files,scenario); }
  catch (error) {
    if (["MISSING_ASSET","QUALITY_GATE_FAILED"].includes(error.code)) return escape(error.message);
    throw error;
  }
  throw new Error("Expected the demonstration to stop.");
}
export function render(model) {
  const {report:r, data, blocks, notes, brief, files, cases} = model;
  const linked=new Set();
  const body=blocks.map(b=>{
    if (b.alt) return `<figure>${image(files["photo.png"],b.alt,960,552)}<figcaption>一片叶子，一艘小船</figcaption></figure>`;
    let text=escape(b.text);
    const kept=b.text.includes(r.quote);
    if (kept) text=text.replace(escape(r.quote),`<mark>${escape(r.quote)}</mark>`);
    r.keywords.forEach((kw,i)=>{if(linked.has(i)||!text.includes(escape(kw)))return; linked.add(i); text=text.replace(escape(kw),`<span class="word" id="key${i}">${escape(kw)}</span>`);});
    return `<p${kept?' id="kept" tabindex="-1"':''}>${text}</p>`;
  }).join("\n");
  const scenes=[
    ["preview","只预览","已停在本地预览","检查结果仅供审阅。账号未连接，未写入微信。"],
    ["missing-photo","缺图","缺图，停止生成",rejection(files,"missing-photo")],
    ["lost-quote","删原话","原话丢失，停止生成",rejection(files,"lost-quote")],
    ["duplicate","重复保存","两次模拟保存，一份回执",`共模拟 ${cases.duplicate.attempts} 次保存，生成 ${cases.duplicate.simulatedReceipts} 份内存回执。未写入微信草稿。`],
    ["decline","暂不发布","已拒绝发布，流程停止",`没有读取粉丝信息，后续外部请求 ${cases.decline.externalRequests} 次。`]
  ];
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'sha256-${createHash("sha256").update(styles).digest("base64")}'; base-uri 'none'; form-action 'none'; connect-src 'none'; frame-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(data.title)} · 公众号 Creator</title>
<style>${styles}</style>
</head>
<body>
<header><div class="bar"><div class="brand"><i class="emblem" aria-hidden="true"></i>公众号 Creator</div>
<div class="badge"><b></b> 离线审稿 <span>· 合成示例</span></div></div></header>
<main>
<section class="side" aria-label="审稿记录" id="review">
<div class="kicker"><i></i>创作手记 <span>01</span> / 公园随笔</div>
<h1>留住作者的那句话</h1>
<div class="quote"><blockquote>${escape(notes.note).replace(escape(r.quote),`<strong>${escape(r.quote)}</strong>`)}</blockquote>
<a href="#kept" class="goto">去正文看原话 <span>↗</span></a></div>
<details><summary>写作前的两次追问<span>模拟对话</span></summary>
<dl>${notes.conversation.map(([q,a])=>`<dt>${escape(q)}</dt><dd>${escape(a)}</dd>`).join("")}</dl></details>
<div class="check-head"><h2>对照简报</h2><span>${r.checks} 项规则通过</span></div>
<div class="checks">
<div><i>✓</i><b>原句</b>在正文第 ${r.quoteParagraph} 段完整保留</div>
<div><i>✓</i><b>细节</b>${r.keywords.map((k,i)=>`<a href="#key${i}">${escape(k)} ↗</a>`).join("")}</div>
<div><i>✓</i><b>边界</b>未命中简报列出的禁写原句</div>
<div><i>✓</i><b>配图</b>封面和正文插画已嵌入</div>
</div>
<p class="manual">需人工复核　姓名、面孔与地点，观点是否准确</p>
<details><summary>读者、观点与摘要</summary><dl><dt>写给谁</dt><dd>${escape(brief.audience)}</dd><dt>作者的想法</dt><dd>${escape(brief.thesis)}</dd><dt>文章摘要</dt><dd>${escape(data.description)}</dd></dl></details>
<section class="lab" aria-label="离线演练">
<div class="check-head"><h2>如果下一步……</h2><small>模拟结果 · 原稿不变</small></div>
<div class="choices">
${scenes.map(([id,label])=>`<input type="radio" name="scenario" id="${id}" ${id===r.scenario?"checked":""}><label for="${id}">${label}</label>`).join("")}
${scenes.map(([id,,title,message])=>`<div class="result ${id}"><b>${title}</b><p>${message}</p></div>`).join("")}
</div>
</section>
<div class="ledger">真实草稿 <b>0</b>　 公开发表 <b>0</b>　 全部粉丝群发 <b>0</b></div>
</section>
<section class="stage" aria-label="手机排版">
<input type="radio" id="w360" name="width"><input type="radio" id="w390" name="width" checked>
<input type="checkbox" id="plain">
<div class="tools"><b>手机预览</b><div class="widths"><label for="w360">360</label><label for="w390">390</label></div>
<label class="plain" for="plain">纯净阅读</label></div>
<div class="frame"><article tabindex="0" aria-label="${escape(data.title)}">
<h2 id="top">${escape(data.title)}</h2><div class="author">${escape(data.author)} <span>·　生活随笔</span></div>
${image(files["cover.png"],"夕阳下，戴黄帽的孩子蹲在树边摆弄石头",960,438)}
${body}
<div class="end">●　●　●</div><a class="back" href="#top">回到篇首 ↑</a>
</article></div>
<div class="caption">本地近似排版 · 微信客户端效果待复核</div>
<a class="mobile-back" href="#review">返回审稿记录 ↑</a>
</section>
</main>
</body>
</html>
`;
}
