let pending=null;
function pick(action,key=""){
  if(loading)return toast("正在处理文件，请稍候");
  pending={action,key,version,pos:$("body").selectionEnd};
  $("picker").multiple=action==="insert";
  $("picker").click();
}
$("addPicture").onclick=$("chooseBody").onclick=()=>pick("insert");
$("chooseCover").onclick=()=>pick("cover");
function insertRefs(keys,pos=$("body").selectionEnd){
  const lines=keys.map(key=>"![]("+key+")").join("\n\n");
  const prefix=pos>0?"\n\n":"",suffix=pos<doc.body.length?"\n\n":"";
  replaceRange(prefix+lines+suffix,pos,pos);
}
function gallery(){
  const missing=analysis.issues.map((x,i)=>x.code==="MISSING_IMAGE"?btn("补图 · "+esc(x.at.key),`data-supply="${i}"`,"soft"):"").join("");
  $("missing").innerHTML=missing+(doc.cover?btn("取消封面",'id="noCover"',"remove"):"");
  $("assets").innerHTML=doc.images.map(({src,key},i)=>`<div class="asset"><img src="${src}" alt=""><div class="grow"><p>${esc(key)}</p>
  <div class="tag">${doc.cover===key?"封面　":""}${analysis.refs.some(r=>!r.cover&&r.key===key)?"正文使用中":doc.cover===key?"":"未使用"}</div></div>
  <div class="row">${btn(doc.cover===key?"换封面":"设为封面",`data-cover="${i}"`)}
  ${btn("插入",`data-insert="${i}"`,"soft")}${btn("删除",`data-drop="${i}"`,"remove")}</div></div>`).join("")||
   '<div class="empty">文字也可以单独成稿。<br>选封面，或把图片插入上次编辑的位置。</div>';
}
$("pics").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  const {cover,insert,drop,supply}=b.dataset;
  if(supply!=null)pick("repair",analysis.issues[supply].at.key);
  if(cover!=null){
    if(doc.cover===doc.images[cover].key)return pick("cover");
    doc.cover=doc.images[cover].key;changed();
  }
  if(b.id==="noCover"){doc.cover="";changed();}
  if(insert!=null)insertRefs([doc.images[insert].key]);
  if(drop!=null){
    const key=doc.images[drop].key;
    dialog("移除这张图？",`<p>将从本页移除「${esc(key)}」，不会改动原文件。保留对应插图标记，方便补图。无需配图时，可删除正文里的图片标记。</p><div class="row"><button class="outlined" id="cancel">取消</button><button class="primary" id="drop">移除图片</button></div>`);
    $("cancel").onclick=closeModal;
    $("drop").onclick=()=>{doc.images.splice(drop,1);if(doc.cover===key)doc.cover="";changed();};
  }
};
$("preview").onclick=e=>{
  const at=e.target.closest("[data-repair]")?.dataset.repair;
  if(at==null)return;
  const b=analysis.parts[at];
  if(b.key)pick("repair",b.key);else locate({field:"body",at:b});
};
function fileKey(name,images){
  const base=imageKey(name)||"image.jpg";
  const dot=base.lastIndexOf(".");
  let key=base,n=2;
  while(images.some(i=>i.key===key))key=base.slice(0,Math.min(dot,128))+"-"+(n++)+base.slice(dot);
  return key;
}
async function transaction(callback){
  if(loading)return toast("请等待上一次文件处理完成。");
  const token=++job,start=version;
  loading=true;
  toast("正在本机处理文件…");
  try{
    const apply=await callback();
    if(job!==token||version!==start)return toast("稿件已变化，未导入。请重新选择。",true);
    loading=false;
    $("toast").hidden=true;
    apply();
  }catch(e){
    toast(e instanceof Error && !["TypeError","SyntaxError","NotReadableError","RangeError","InvalidStateError"].includes(e.name)?e.message:"文件不完整、过大或编码不支持。原稿已保留。",true);
  }finally{if(job===token)loading=false;}
}
$("picker").onchange=()=>{
  const picks=[...$("picker").files];$("picker").value="";
  const task=pending;pending=null;
  if(!picks.length||!task)return;
  if(task.version!==version)return toast("文章已更新，请重新选择图片。",true);
  transaction(async()=>{
    if(picks.length+doc.images.length>MAX_IMAGES)throw Error("最多保留 10 张图，请先删除未使用的图片。");
    const images=[...doc.images],toInsert=[];
    let cover=doc.cover;
    for(const file of picks){
      if(file.size>MAX_IMAGE_BYTES)throw Error("单张图片不能超过 8 MiB。");
      if(!/\.(png|jpe?g|webp)$/i.test(file.name))throw Error("请选择 PNG、JPEG 或 WebP。");
      const src=await sanitized(await file.arrayBuffer());
      const matches=[...new Set(analysis.refs.filter(r=>r.key&&r.key.split("/").at(-1)===file.name.normalize("NFC")&&!images.some(i=>i.key===r.key)).map(r=>r.key))];
      const key=task.key||(matches.length===1?matches[0]:fileKey(file.name,images));
      if(!imageKey(key)||images.some(pic=>pic.key===key))throw Error("图名冲突，请检查图片清单。");
      images.push({key,src});
      if(task.action==="cover")cover=key;
      if(task.action==="insert"&&!analysis.refs.some(r=>r.key===key))toInsert.push(key);
    }
    return ()=>{
      doc.images=images;doc.cover=cover;
      if(toInsert.length)insertRefs(toInsert,task.pos);else changed();
      toast(task.action==="repair"?"已补上图片":"已添加 "+picks.length+" 张本地图");
    };
  });
};
async function restore(source){
  const data=JSON.parse(source);
  const invalid=()=>{throw Error("副本格式不正确，未替换原稿。");};
  if(data?.format!=="creator/2"||!data.content||!Array.isArray(data.content.images)||data.content.images.length>MAX_IMAGES)invalid();
  const next=empty(),d=data.content;
  for(const f of [...fields,"cover","theme"]){
    if(typeof d[f]!=="string"||d[f].length>80000||d[f].includes("\0"))invalid();
    next[f]=d[f].replace(/\r\n?/g,"\n");
  }
  if(!Object.hasOwn(THEMES,next.theme))invalid();
  for(const image of d.images){
    if(typeof image?.key!=="string"||imageKey(image.key)!==image.key||!image.key||next.images.some(i=>i.key===image.key)||
      typeof image.src!=="string"||image.src.length>4600000||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image.src))invalid();
    const raw=Uint8Array.from(atob(image.src.split(",")[1]),v=>v.charCodeAt(0));
    next.images.push({key:image.key,src:await sanitized(raw.buffer)});
  }
  return next;
}
$("manuscript").onchange=()=>{
  const file=$("manuscript").files[0];$("manuscript").value="";
  if(!file)return;
  transaction(async()=>{
    const backup=/\.creator\.json$/i.test(file.name);
    if(!backup&&!/\.(txt|md|markdown)$/i.test(file.name))throw Error("请选择 .txt、.md 或 .creator.json 工作副本。");
    if(file.size>(backup?48*1024*1024:200000))throw Error("文件过大。正文最多 4 万字符，副本上限 48 MiB。");
    const raw=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
    const next=backup?await restore(raw):importText(raw);
    return ()=>confirmChange(()=>{
      newDocument(next);
      toast(backup?"已恢复工作副本，请重新审阅":"已导入，请核对标题和配图");
    });
  });
};
function download(name,text,type){
  const link=document.createElement("a");
  const src=URL.createObjectURL(new Blob([text],{type:type+";charset=utf-8"}));
  link.href=src;link.download=name;link.rel="noopener";
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(src),30000);
}
$("save").onclick=()=>{
  if(loading)return toast("请等待文件处理完成。");
  dialog("保存工作副本",'<p>包含文字、审稿要求和全部图片（含未用图片），仅供自己继续编辑。请保存在可信位置。下次点「导入文稿」选择 .creator.json 文件。</p><p class="note">副本为明文，已选图片经过压缩。导入时会重新校验和编码。</p><button class="primary" id="saveNow">下载工作副本</button>');
  $("saveNow").onclick=()=>{
    const text=JSON.stringify({format:"creator/2",content:doc});
    if(new Blob([text]).size>48*1024*1024 || fields.some(f=>doc[f].length>80000)){$("content").insertAdjacentHTML("beforeend","<p>内容过长，请先缩小文稿或图片。</p>");return;}
    download("article.creator.json",text,"application/json");
    closeModal();toast("已请求下载，请确认文件已保存。");
  };
};
$("expand").onclick=()=>dialog("阅读预览",`<article class="paper ${doc.theme}">${article(doc,analysis)}</article>`,"reading");
$("openExport").onclick=()=>{
  if(loading)return toast("正在处理文件，请稍候。");
  if(!analysis.ok){
    visibleView("check");$("checks").scrollIntoView({block:"center"});toast("请先处理审稿结果中的待修订项。",true);return;
  }
  const stamp=version;
  const warnings=analysis.warnings.map(w=>`<p>${esc(w.message)}</p>`).join("");
  dialog("导出成品",`<div class="summary"><b>${esc(doc.title)}</b><p>${doc.body.replace(/\s/g,"").length} 字 · ${analysis.used.size} 张图片 · ${Object.values(analysis.counts).reduce((x,y)=>x+y,0)} 条自定要求</p>${warnings}</div>
    <p class="note">HTML 包含本篇正文和使用的图片，可断网阅读。复制文字保留图注，不含图片。两者都不含审稿要求。</p>
    <label class="ack"><input type="checkbox" id="consent">我已核对本版的原意、姓名与地点、图片中的面孔和使用权，同意导出到本机。</label>
    <div class="row"><button class="outlined" id="copy" disabled>复制文字</button><button class="primary" id="download" disabled>${icon("out")}下载 HTML</button></div>
    <div id="feedback" role="status"></div><button class="muted" id="showSource" disabled>下载受限？手动保存 HTML 源码</button>`);
  $("consent").onchange=()=>{
    $("showSource").disabled=$("copy").disabled=$("download").disabled=!$("consent").checked;
    if(!$("consent").checked)$("feedback").replaceChildren();
  };
  const approved=()=>stamp===version&&analysis.ok&&$("modal").open&&$("consent")?.checked;
  $("showSource").onclick=()=>{
    if(!approved())return;
    $("feedback").innerHTML='<p>复制下方全部源码，用纯文本编辑器按 UTF-8 保存为 article.html。</p><textarea class="box" aria-label="成品源码" readonly id="manual"></textarea>';
    $("manual").value=finished(doc,true);$("manual").select();
  };
  $("download").onclick=()=>{
    if(!approved())return;
    try{
      const html=finished(doc,true);
      const title=doc.title.replace(/[^\p{L}\p{N} -]/gu,"").slice(0,64).trim();
      download("阅读-"+(title||"文章")+".html",html,"text/html");
      closeModal();toast("已请求下载 HTML，请在下载列表确认。");
    }catch(e){$("feedback").textContent="无法导出，请检查图片或浏览器下载权限。";}
  };
  $("copy").onclick=async()=>{
    if(!approved())return;
    const text=plainText(doc,analysis),feedback=$("feedback");
    try{
      await navigator.clipboard.writeText(text);
      feedback.textContent="文字已复制。";
    }catch{
      if(approved()&&feedback===$("feedback")){
        feedback.innerHTML='<p>浏览器限制剪贴板，请手动复制下方已选文字。</p><textarea class="box" readonly id="manual"></textarea>';
        $("manual").value=text;$("manual").select();
      }
    }
  };
};
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
newDocument(structuredClone(SAMPLE),true);
