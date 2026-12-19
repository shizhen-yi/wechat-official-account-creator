// This file and the two pure modules are inlined into index.html at build time.
const $=id=>document.getElementById(id);
const all=selector=>Array.from(document.querySelectorAll(selector));
const icons={
  shield:"M12 3 4 6v6q0 5 8 9 8-4 8-9V6z M8 12l3 3 5-6",
  book:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  plus:"M12 4v16M4 12h16",x:"M5 5l14 14M5 19 19 5",
  out:"M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5",
  folder:"M2 18V5h8l2 3h9v3M2 19l3-8h17l-3 8z",
  pen:"M4 16 17 3l4 4-13 13-5 1z M14 6l4 4M12 20h9",
  list:"M9 5h12M9 12h12M9 19h12M2 5l2 2 3-4M2 12l2 2 3-4M2 19l2 2 3-4",
  image:"M3 3h18v18H3zM3 17l6-6 6 6 3-3 3 3 M16 7a1.5 1.5 0 1 0 .01 0",
  save:"M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6",
  right:"M8 5l7 7-7 7",person:"M12 3a4 4 0 1 0 .01 0M5 21v-2a7 5 0 0 1 14 0v2",
  quote:"M3 8h7v6q0 5-6 6l3-5H3z M14 8h7v6q0 5-6 6l3-5h-4z",
  bullets:"M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1",
  pin:"M3 15l5-6 3-6h8v10H5M11 13v8",info:"M12 2a10 10 0 1 0 .01 0M12 11v6M12 7v.5",
  phone:"M6 2h12v20H6z M11 19h2", expand:"M4 10V4h6M14 4h6v6M20 14v6h-6M4 14v6h6",
  ok:"M12 2a10 10 0 1 0 .01 0M7 12l4 4 6-8",warning:"M12 2 2 21h20z M12 9v5M12 17v.3",
  locate:"M5 18 18 5M6 5h12v12"
};
const icon=k=>`<i class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg></i>`;
all("[data-icon]").forEach(el=>el.outerHTML=icon(el.dataset.icon));
const fields=["title","author","body","quote","details","ban"];
let doc,analysis,version=0,dirty=false,sample=false,timer,job=0,loading=false,mode="write";
const small=()=>matchMedia("(max-width:920px)").matches;
const btn=(text,props,cl="")=>`<button class="${cl}" ${props}>${text}</button>`;
function toast(message,bad=false){
  clearTimeout(timer);
  $("toast").textContent=message;
  $("toast").className=bad?"notice":"";
  $("toast").hidden=false;
  timer=setTimeout(()=>$("toast").hidden=true,3400);
}
function dialog(title,html,cls=""){
  $("heading").textContent=title;
  $("content").innerHTML=html;
  $("modal").className=cls;
  if(!$("modal").open)$("modal").showModal();
  $("modal").scrollTop=0;
}
function closeModal(){if($("modal").open)$("modal").close();$("content").replaceChildren();}
$("close").onclick=closeModal;
$("modal").addEventListener("cancel",()=>{$("content").replaceChildren();});
$("modal").onclick=e=>{if(e.target===$("modal")){
  const b=e.target.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal();
}};
function visibleView(v){
  document.body.dataset.view=v;
  all("[data-view]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.view===v));
  if(small())window.scrollTo(0,0);
}
function tab(t){
  mode=t;
  for(const n of ["write","rules","pics"])$(n).hidden=n!==t;
  all("[data-tab]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.tab===t));
  if(t==="pics")gallery();
  visibleView("edit");
}
all("[data-tab]").forEach(b=>b.onclick=()=>tab(b.dataset.tab));
all("[data-view]").forEach(b=>b.onclick=()=>visibleView(b.dataset.view));
all("[data-size]").forEach(b=>b.onclick=()=>{
  all("[data-size]").forEach(x=>x.setAttribute("aria-pressed",x===b));
  $("phone").classList.toggle("narrow",b.dataset.size==="360");
});
all("[data-style]").forEach(b=>b.onclick=()=>{
  if(doc.theme===b.dataset.style)return;
  doc.theme=b.dataset.style; changed(); toast("排版已切换为"+b.title);
});
$("return").onclick=()=>tab("write");
$("revise").onclick=()=>tab("rules");
function newDocument(next,example=false){
  doc=next; sample=example;dirty=false;version++;job++;loading=false;
  for(const f of fields)$(f).value=doc[f];
  $("body").setSelectionRange(0,0);$("body").scrollTop=0;
  $("preview").scrollTop=0;
  closeModal();tab("write");paint();
}
function changed(){
  version++;dirty=true;sample=false;
  closeModal();
  paint();
}
for(const f of fields)$(f).addEventListener("input",()=>{
  doc[f]=$(f).value;changed();
});
function paint(){
  analysis=audit(doc);
  const a=analysis;
  $("intro").hidden=!sample;
  $("imageCount").textContent=doc.images.length;
  $("num").textContent=doc.body.replace(/\s/g,"").length+" 字";
  $("preview").className="paper "+doc.theme;
  const pos=$("preview").scrollTop;
  $("preview").innerHTML=article(doc,a,true)+(!doc.body?'<div class="empty">写下正文后，在这里查看排版</div>':"");
  $("preview").scrollTop=pos;
  all("[data-style]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.style===doc.theme));
  const review=a.warnings.some(x=>x.code==="QUOTE_CONTEXT");
  $("status").className="state"+(a.ok&&!review?"":" bad");
  $("status").innerHTML=icon(a.ok&&!review?"ok":"warning")+
    (!a.ok?a.issues.length+" 项待修订":review?"原话待核对":"规则通过");
  $("badge").textContent=!a.ok?a.issues.length:review?"!":"✓";
  const issue=(x,index)=>{
    const missing=x.code==="MISSING_IMAGE";
    const edit=x.code==="MISSING_TERM";
    const put=edit&&x.field==="quote"?btn("核对原位恢复",`data-append="${index}"`):edit?btn("将细节补到文末",`data-detail="${index}"`):missing?btn("补图",`data-fix="${index}"`):"";
    return `<div class="cell ${x.code==="PRIVATE"||x.code==="TEXT_ONLY"||x.code==="MIXED_NUMBER"||x.code==="QUOTE_CONTEXT"?"warn":"err"}">${icon("warning")}<span class="grow">${esc(x.message)}</span>${put}${btn(x.field==="cover"?"改封面":edit?"改要求":"定位",`data-go="${index}"`)}</div>`;
  };
  const matches=a.matches.map((m,i)=>btn(esc(m.term.length>32?m.term.slice(0,32)+"…":m.term)+' ↗',`data-match="${i}"`,"goto"));
  const row=(name,value)=>`<div class="cell">${icon("ok")}<b>${name}</b><div class="grow">${value}</div></div>`;
  const problems=[...a.issues,...a.warnings];
  const rules=Object.values(a.counts).reduce((p,x)=>p+x,0);
  const rows=a.ok?[
    ...["quote","details"].map((key,i)=>a.counts[key]?row(i?"细节":"原话",matches.filter((_,n)=>a.matches[n].field===key).join("")):""),
    a.counts.ban?row("禁写",`未命中 ${a.counts.ban} 条禁写内容`):"",
    rules?"":btn("＋ 添加原话、必留细节和禁写结论",'id="addRules"',"soft"),
    row("配图",a.refs.length?`已匹配 ${a.used.size} 张本地图 · 请人工核对隐私`:"纯文字稿，无需配图")
  ].join(""):"";
  $("results").innerHTML=problems.slice(0,24).map(issue).join("")+(problems.length>24?"<p>先处理以上问题，再检查剩余条目。</p>":"")+rows;
  if(mode==="pics")gallery();
}
function focusRange(key,start,end){
  const el=$(key);tab(["quote","details","ban"].includes(key)?"rules":"write");
  el.focus();el.setSelectionRange(Math.max(0,start),Math.max(0,end));
  if(el.tagName==="TEXTAREA"){
    const pct=el.value.slice(0,start).split("\n").length/(el.value.split("\n").length+1);
    el.scrollTop=Math.max(0,el.scrollHeight*pct-el.clientHeight*.45);
    el.setSelectionRange(start,start);el.setSelectionRange(start,end);
  }
}
function locate(x){
  if(x.field==="cover"){tab("pics");return;}
  const s=doc[x.field];
  let start=x.at?.start??0,end=x.at?.end??s.length;
  if(x.rule){
    const pos=s.indexOf(x.rule,start);
    if(pos>=0&&pos<end){start=pos;end=start+x.rule.length;}
  }
  focusRange(x.field,start,end);
}
function jump(index){
  visibleView("read");
  const el=$("block-"+index);
  if(!el)return;
  el.scrollIntoView({block:"center"});el.classList.add("flash");
  setTimeout(()=>el.classList.remove("flash"),2100);
}
$("results").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  const {go,match,append,fix}=b.dataset;
  const problems=[...analysis.issues,...analysis.warnings];
  if(b.id==="addRules")tab("rules");
  if(go!=null)locate(problems[go]);
  if(match!=null)jump(analysis.matches[match].index);
  if(append!=null) repairQuote(problems[append]);
  const detail=problems[b.dataset.detail];
  if(detail?.field==="details"&&detail.rule){
    const end=doc.body.length;
    replaceRange((doc.body.trim()?"\n\n":"")+detail.rule,end,end);
    toast("已将细节补到文末，请核对上下文");
  }
  if(fix!=null)pick("repair",problems[fix].at.key);
};
function repairQuote(problem){
  const term=problem?.rule;
  const candidate=insertionCandidates(doc.body,term||"");
  if(candidate.length!==1){
    toast("无法安全定位原句，请手动核对，未做修改。",true);
    locate(problem);return;
  }
  const c=candidate[0],before=doc.body,after=before.slice(0,c.at)+c.text+before.slice(c.at);
  const repairVersion=version;
  const preview=`<p>检测到原话中间有一段连续文字缺失。请确认插入位置和内容：</p><div class="repair-diff"><p><b>当前：</b>${esc(before.slice(Math.max(0,c.at-18),c.at)+"［缺口］"+before.slice(c.at,c.at+22))}</p><p><b>恢复：</b>${esc(after.slice(Math.max(0,c.at-18),c.at))}<mark>${esc(c.text)}</mark>${esc(after.slice(c.at+c.text.length,c.at+c.text.length+22))}</p></div><p class="note">只会在这一处插入精确原文，不会追加到文末。</p><div class="row"><button class="outlined" id="cancelRepair">暂不恢复</button><button class="primary" id="applyRepair">确认原位恢复</button></div>`;
  dialog("核对原位恢复",preview);
  $("cancelRepair").onclick=closeModal;
  $("applyRepair").onclick=()=>{
    if(version!==repairVersion){closeModal();toast("正文已有变化，请重新检查。",true);return;}
    closeModal();replaceRange(c.text,c.at,c.at);
    const appliedVersion=version;
    dialog("已原位恢复",`<p>已插入 <mark>${esc(c.text)}</mark>，请继续检查手机预览和审稿结果。</p><p class="note">如这不是你要的版本，可在未继续编辑前撤销本次恢复。</p><button class="outlined" id="undoRepair">撤销本次恢复</button>`);
    $("undoRepair").onclick=()=>{
      if(version!==appliedVersion){toast("正文已有后续修改，未自动覆盖。",true);return;}
      replaceRange("",c.at,c.at+c.text.length);closeModal();toast("已撤销原位恢复");
    };
  };
}
function replaceRange(text,from,to){
  const body=$("body");
  tab("write");
  body.focus();body.setRangeText(text,from,to,"end");
  doc.body=body.value;changed();
  const caret=from+text.length;
  body.setSelectionRange(caret,caret);
  if(caret>=doc.body.length-1)body.scrollTop=body.scrollHeight;
}
all("[data-format]").forEach(b=>b.onclick=()=>{
  const el=$("body"),a=el.selectionStart,z=el.selectionEnd;
  const mode=b.dataset.format;
  const selected=el.value.slice(a,z)||({h:"小标题",l:"列表项",b:"重点文字",q:"引用内容"})[mode];
  const pre=mode==="b"?"**":(a&&el.value[a-1]!=="\n"?"\n":"")+({h:"## ",l:"- ",q:"> "})[mode];
  const post=mode==="b"?"**":(z<el.value.length&&el.value[z]!=="\n"?"\n":"");
  replaceRange(pre+selected+post,a,z);
  el.setSelectionRange(a+pre.length,a+pre.length+selected.length);
});
$("keep").onclick=()=>{
  const el=$("body"),v=el.value.slice(el.selectionStart,el.selectionEnd).trim();
  if(!v){tab("rules");$("quote").focus();toast("可在这里填写，或先选中正文中的一句话");return;}
  doc.quote=[...new Set([...terms(doc.quote),...terms(v)])].join("\n");$("quote").value=doc.quote;
  changed();toast("原话已加入审稿要求");
};
function confirmChange(callback){
  if(!dirty){callback();return;}
  dialog("替换当前文章？",'<p>当前修订只保留在此页面。可先关闭窗口，点「存副本」备份文字、要求和配图。</p><div class="row"><button class="outlined" id="cancel">保留当前稿</button><button class="primary" id="replace">确认替换</button></div>');
  $("cancel").onclick=closeModal;$("replace").onclick=()=>{closeModal();callback();};
}
function askNew(){
  dialog("从哪里开始？",`<p class="note">内容只在此页面处理。导入的文章不会继承示例的图片或审稿要求。</p>
  ${btn(icon("pen")+"<span>空白文稿 / 粘贴文字<small>直接在编辑器里写下第一段</small></span>",'id="blank"',"action")}
  ${btn(icon("folder")+"<span>导入文件<small>纯文本、Markdown 或 Creator 工作副本</small></span>",'id="fromFile"',"action")}
  ${btn(icon("book")+"<span>重新打开示例<small>试改原话，看看审稿结果如何变化</small></span>",'id="fromSample"',"action")}`);
  $("blank").onclick=()=>confirmChange(()=>{newDocument(empty());$("title").focus();});
  $("fromFile").onclick=()=>{closeModal();$("manuscript").click();};
  $("fromSample").onclick=()=>confirmChange(()=>newDocument(structuredClone(SAMPLE),true));
}
$("new").onclick=$("start").onclick=askNew;
$("example").onclick=()=>confirmChange(()=>newDocument(structuredClone(SAMPLE),true));
$("import").onclick=()=>$("manuscript").click();
$("safety").onclick=()=>dialog("仅在本机处理",'<p>只读取你选择的文件。图片在浏览器里重新编码，未使用的图片不随成品导出。</p><p class="note">不联网，不读取账号，不写微信草稿，不自动保存。关闭或刷新前请手动存副本。副本含全部审稿要求和图片，请妥善保管。</p>');
$("help").onclick=()=>dialog("写作与隐私",'<p>每行一段，支持 ## 小标题、**加粗**、&gt; 引用、- 列表和 ![图注](图名.png)。网页标签按文字显示，链接不跳转。</p><p class="note">用 UTF-8 的 .txt 或 .md 导入。第一行 # 标题会自动拆出。图片只能手动选择。纯文本也能导出，无需配图。</p><p>只在本地处理，不联网或自动保存。刷新前请点「存副本」。副本含要求及所有配图，成品只含可见内容。</p>');
