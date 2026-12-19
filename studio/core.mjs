import {inspectQuote} from "../scripts/quote.mjs";
// Shared with the standalone browser application. All resource access stays in the UI.
export const THEMES = Object.freeze({pine:"#17604c",sun:"#9e522b",ink:"#35485b"});
export const MAX_TEXT=40000, MAX_IMAGES=10, MAX_IMAGE_BYTES=8*1024*1024;
export function empty(){
  return {title:"",author:"",body:"",quote:"",details:"",ban:"",cover:"",images:[],theme:"pine"};
}
export const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function imageKey(ref){
  const name=ref.trim().replace(/^\.\//,"").normalize("NFC");
  if(!name || name.length>150 || /[\\:?#%<>"|*()\[\]\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name)
      || name.split("/").some(p=>!p||p.trim().startsWith(".")) || !/\.(png|jpe?g|webp)$/i.test(name))return "";
  return name;
}
export function importText(raw){
  const d=empty();
  if(typeof raw!=="string"||raw.length>MAX_TEXT||raw.includes("\0"))throw Error("文稿限 4 万字符，请选择 UTF-8 纯文本。");
  let body=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
  const header=body.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if(header){
    const meta=new Map();
    for(const line of header[1].split("\n")){
      const m=line.match(/^([A-Za-z]+):\s*(.*)$/);
      if(m)meta.set(m[1],m[2].trim().replace(/^(['"])(.*)\1$/,"$2"));
    }
    d.title=meta.get("title")||"";
    d.author=meta.get("author")||"";
    d.cover=meta.get("coverImage")||meta.get("cover")||"";
    if(d.cover)d.cover=imageKey(d.cover)||d.cover;
    body=body.slice(header[0].length).trim();
  }
  const heading=body.match(/^#\s+([^\n]+)(?:\n|$)/);
  if(heading && (!d.title||d.title===heading[1].trim())){
    d.title=heading[1].trim();body=body.slice(heading[0].length).trim();
  }
  d.body=body;
  if(!d.body&&!d.title) throw Error("文稿为空，原来的内容已保留。");
  return d;
}

function fragments(source){
  const clean=s=>s.replace(/\[([^\]\n]{1,500})\]\([^)\n]{1,1500}\)/g,"$1");
  const parts=[];
  const pat=/\*\*([^\n*]+)\*\*/g;
  let last=0;
  for(const m of source.matchAll(pat)){
    if(last<m.index)parts.push({text:clean(source.slice(last,m.index))});
    parts.push({text:clean(m[1]),bold:true});last=m.index+m[0].length;
  }
  if(last<source.length)parts.push({text:clean(source.slice(last))});
  return parts;
}
export function blocks(body){
  const out=[];
  let start=0;
  for(const line of body.split("\n")){
    const add=(type,value,from,raw,extra={})=>{
      if(!value.trim() && type!=="image")return;
      const parts=type==="image"?[]:fragments(value.trim());
      out.push({type,parts,text:parts.map(p=>p.text).join(""),raw,start:start+from,end:start+from+raw.length,...extra});
    };
    const text=(str,from)=>{
      const prefix=str.match(/^\s*(#{1,4}\s+|>\s*|[-+*]\s+|\d{1,3}\.\s+)/);
      const mark=prefix?.[1]?.trim()||"";
      const type=mark.startsWith("#")?"h":mark===">"?"q":mark?"li":"p";
      add(type,str.slice(prefix?.[0].length||0),from,str,{bullet:/^\d/.test(mark)?mark:"•"});
    };
    let cursor=0;
    for(const m of line.matchAll(/!\[([^\]\n]{0,500})\]\(([^)\n]{0,1800})\)/g)){
      text(line.slice(cursor,m.index),cursor);
      const ref=m[2].trim();
      add("image","",m.index,m[0],{alt:m[1],ref,key:imageKey(ref)});
      cursor=m.index+m[0].length;
    }
    text(line.slice(cursor),cursor);
    start+=line.length+1;
  }
  return out;
}
export const terms=v=>[...new Set(v.split(/\r?\n/).map(t=>t.trim()).filter(Boolean))];
export function audit(d){
  const parts=blocks(d.body);
  const issues=[], warnings=[],matches=[],refs=[];
  const error=(code,field,message,at,rule)=>issues.push({code,field,message,at,rule});
  const visible=parts.map((b,i)=>({b,i})).filter(({b})=>b.type!=="image");
  const prose=visible.filter(({b})=>b.type!=="h");
  if(!d.title.trim())error("NO_TITLE","title","给文章写一个标题");
  if(!prose.some(({b})=>b.text.trim()))error("NO_BODY","body","写下正文，或导入一篇文稿");
  if(visible.length>0&&visible.every(({b})=>!b.text.trim()))error("BAD_TEXT","body","请补充有效的文字内容");
  if(d.body.length>MAX_TEXT||d.title.length>120||d.author.length>60)error("TOO_LONG",d.title.length>120?"title":d.author.length>60?"author":"body","标题限 120 字，作者限 60 字，正文限 4 万字符");
  if(parts.length>1500)error("BLOCK_LIMIT","body","段落太多，请拆成多篇审阅");
  const compact=s=>s.replace(/\s+/g,"");
  const counts={};
  for(const field of ["quote","details","ban"]){
    const list=terms(d[field]);
    counts[field]=list.length;
    if(list.length>24||d[field].length>2000){error("RULE_LIMIT",field,"每组最多 24 行，共 2000 字符");continue;}
    for(const term of list){
      const brief=term.length>36?term.slice(0,36)+"…":term;
      if(field==="ban") {
        const needle=compact(term);
        for(const k of ["title","author"])if(compact(d[k]).includes(needle))error("BANNED",k,"出现禁写内容「"+brief+"」",null,term);
        const found=parts.find(b=>compact(b.type==="image"?b.alt:b.text).includes(needle));
        if(found)error("BANNED","body","出现禁写内容「"+brief+"」",found,term);
        else if(parts.map(b=>compact(b.text)).join("").includes(needle))error("BANNED","body","段落间出现禁写内容「"+brief+"」",null,term);
        continue;
      }
      let hit;
      if(field==="quote") {
        let partial, review;
        for(const entry of prose) {
          const result=inspectQuote(entry.b.text,term);
          if(result.exact>=0)hit??=entry;
          if(result.partial>=0)partial??=entry;
          if(result.review>=0)review??=entry;
          if(hit&&partial&&review)break;
        }
        if(partial&&!hit) {
          error("PARTIAL_NUMBER","body","「"+brief+"」只匹配了数字的一部分。请核对原文，补全数字、正负号或上下文。",partial.b);
          continue;
        }
        if(review)warnings.push({code:"QUOTE_CONTEXT",field:"body",at:review.b,
          message:"「"+brief+"」字面匹配，但可能截取了单词的一部分，或前面有否定词。请核对这段原文。"});
        if(partial)warnings.push({code:"MIXED_NUMBER",field:"body",at:partial.b,
          message:"找到原话「"+brief+"」。另有一处只匹配了数字的一部分，请确认引用位置。"});
      } else hit=visible.find(({b})=>compact(b.text).includes(compact(term)));
      if(!hit)error("MISSING_TERM",field,(field==="quote"?"原话缺失":"缺少细节")+"「"+brief+"」",null,term);
      else matches.push({field,term,index:hit.i,block:hit.b});
    }
  }
  if(d.cover)refs.push({key:imageKey(d.cover),ref:d.cover,cover:true});
  parts.forEach((p,index)=>{
    if(p.type==="image")refs.push({...p,index});
    else if(/!\[[^\n]*\]/.test(p.raw)||/!\[/.test(p.raw))error("BAD_IMAGE","body","图片标记不完整，请使用 ![图注](图片名.png)",p);
  });
  if(refs.length>16)error("MANY_IMAGES","body","封面与正文合计最多 16 处图片");
  const used=new Set();
  for(const ref of refs){
    const field=ref.cover?"cover":"body";
    if(!ref.key)error("BAD_IMAGE",field,"仅支持已选本地图，不能读取外部网址或绝对路径",ref);
    else if(!d.images.some(pic=>pic.key===ref.key))error("MISSING_IMAGE",field,"缺少"+(ref.cover?"封面":"图片")+"「"+ref.key+"」",ref);
    else used.add(ref.key);
  }
  for(const [key,text] of [["title",d.title],["author",d.author],["body",d.body]]){
    const hit=/(?:\b1[3-9]\d{9}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,})/i.exec(text);
    if(hit)warnings.push({code:"PRIVATE",field:key,message:"可能含手机号或邮箱，请核对是否公开",at:{start:hit.index,end:hit.index+hit[0].length}});
  }
  if(/<[^>\n]+>|\[[^\]\n]+\]\([a-z]+:/i.test(d.body))warnings.push({code:"TEXT_ONLY",field:"body",message:"网页标记按文字显示，普通链接只保留可见文字"});
  return {parts,issues,warnings,matches,counts,refs,used,ok:!issues.length};
}

// An intact word on either side can be shorter than the character anchors.
// Index the exact drafts made by removing one word, with or without a space.
// With one space left, inserting " word" and "word " is the same edit.
function missingWords(term){
  const drafts=new Map();
  for(const match of term.matchAll(/ ([A-Za-z]+)(?= )/g)){
    const offset=match.index+1,word=match[1];
    const left=term.slice(0,offset-1).match(/[A-Za-z0-9]+$/)?.[0];
    const right=term.slice(offset+word.length+1).match(/^[A-Za-z0-9]+/)?.[0];
    if(!left||!right)continue;
    for(const text of [word,word+" "]){
      const before=term.slice(0,offset)+term.slice(offset+text.length);
      // Two identical adjacent words have no unique deletion history.
      const ambiguous=word===left||word===right||drafts.has(before);
      drafts.set(before,ambiguous?null:{offset,text});
    }
  }
  return drafts;
}

// Find a single, exact place where a required phrase appears to have had a
// contiguous span removed. Never guess when the same evidence has two homes.
export function insertionCandidates(body,term){
  if(typeof body!=="string"||typeof term!=="string"||body.length>MAX_TEXT||
     term.length<5||term.length>240||/[\r\n]/.test(term))return [];
  // Work in UTF-16 offsets to match setRangeText. Avoid slicing an emoji,
  // a combining sequence or other multi-code-point graphemes.
  if(!globalThis.Intl?.Segmenter)return [];
  const segmenter=new Intl.Segmenter(undefined,{granularity:"grapheme"});
  const boundaries=s=>new Set([...segmenter.segment(s)].map(part=>part.index).concat(s.length));
  const cuts=boundaries(term),words=missingWords(term);
  const edge=Math.max(2,Math.min(8,Math.floor(term.length/3)));
  const left=term.slice(0,edge),right=term.slice(-edge);
  let only=null,budget=256;
  for(const block of blocks(body)){
    if(block.type==="h"||block.type==="image")continue;
    if(block.text.includes(term))return [];
    // Exclude Markdown destinations, including invisible link text.
    const text=block.raw;
    if(text.includes("]("))continue;
    for(const [before,edit] of words){
      const start=text.indexOf(before);
      if(start===-1)continue;
      if(!edit||only||text.indexOf(before,start+1)!==-1)return [];
      const end=start+before.length,pos=start+edit.offset;
      const valid=boundaries(text);
      if(!valid.has(start)||!valid.has(pos)||!valid.has(end))return [];
      if((/[A-Za-z0-9]$/.test(text.slice(0,start))&&/^[A-Za-z0-9]/.test(term))||
         (/[A-Za-z0-9]$/.test(term)&&/^[A-Za-z0-9]/.test(text.slice(end))))return [];
      only={at:block.start+pos,text:edit.text,before,term};
    }
    for(let start=text.indexOf(left);start!==-1;start=text.indexOf(left,start+1)){
      if(--budget<0)return [];
      const first=start+edge,limit=Math.min(text.length,start+term.length-1);
      const window=text.slice(first,limit);
      for(let tail=window.indexOf(right);tail!==-1;tail=window.indexOf(right,tail+1)){
        if(--budget<0)return [];
        const before=text.slice(start,first+tail+edge);
        if(words.has(before))continue; // Already checked both choices of separator.
        const gap=term.length-before.length;
        for(let i=edge;i<=edge+tail;i++){
          if(!cuts.has(i)||!cuts.has(i+gap))continue;
          if(term.slice(0,i)+term.slice(i+gap)!==before)continue;
          if(only)return [];
          const pos=start+i;
          if(!boundaries(text).has(pos))return [];
          only={at:block.start+pos,text:term.slice(i,i+gap),before,term};
        }
      }
    }
  }
  return only?[only]:[];
}

export function article(d,analysis,reviewMode=false){
  const pic=(key,alt)=>{
    const item=d.images.find(i=>i.key===key);
    if(!item||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(item.src))return '<aside>待补图片</aside>';
    return `<img src="${item.src}" alt="${esc(alt)}">`;
  };
  let imageCount=d.cover?1:0;
  const content=analysis.parts.slice(0,1500).map((p,i)=>{
    const id=reviewMode?` id="block-${i}"`:"";
    if(p.type==="image"){
      if(++imageCount>16)return "<aside>超过图片预览上限</aside>";
      if(!reviewMode&&!p.key)return "";
      const missing=reviewMode&&!d.images.some(x=>x.key===p.key);
      const visual=missing?`<button data-repair="${i}">${p.key?"＋ 补图 · "+esc(p.key):"检查图片引用"}</button>`:pic(p.key,p.alt);
      return `<figure${id}>${visual}${p.alt?`<figcaption>${esc(p.alt)}</figcaption>`:""}</figure>`;
    }
    const s=p.parts.map(x=>x.bold?"<strong>"+esc(x.text)+"</strong>":esc(x.text)).join("");
    const tag=p.type==="h"?"h2":p.type==="q"?"blockquote":"p";
    return `<${tag}${id}>${p.type==="li"?esc(p.bullet)+" ":""}${s}</${tag}>`;
  }).join("");
  return `<h1>${esc(d.title.trim()||"未命名文章")}</h1>${d.author.trim()?`<div class="by">${esc(d.author.trim())}</div>`:""}${d.cover?pic(imageKey(d.cover),"封面"):""}${content}`;
}

export const paperCSS=`
.paper{color:#28312e;text-align:left;overflow-wrap:anywhere;background:#fff;line-break:strict}
.paper.pine{--accent:#17604c;--wash:#f0f6f2}
.paper.sun{--accent:#9c4d20;--wash:#fcf5ea;font-family:"Songti SC","Noto Serif CJK SC",serif}
.paper.ink{--accent:#35485b;--wash:#f2f4f6}
.paper h1{font-size:24px;line-height:1.42;font-weight:680;margin:0 0 12px;letter-spacing:.015em}
.paper .by{font-size:14px;color:var(--accent);margin:0 0 20px}
.paper h2{font-size:19px;line-height:1.55;margin:30px 0 14px;color:var(--accent);font-weight:650}
.paper h2:before{content:"";display:inline-block;width:4px;background:var(--accent);height:.91em;margin-right:10px;vertical-align:-1px}
.paper p,.paper blockquote{font-size:17px;line-height:1.88;letter-spacing:.034em;margin:18px 0;white-space:pre-wrap}
.paper blockquote{border-inline-start:3px solid var(--accent);padding:12px 16px;color:var(--accent);background:var(--wash)}
.paper img{display:block;max-width:100%;width:100%;height:auto;border-radius:6px}
.paper figure{margin:22px 0}
.paper figcaption{font-size:13px;color:#63726d;text-align:center;margin-top:9px}
.paper aside{color:#985225;background:#fff2e4;padding:12px}
.paper strong{color:var(--accent)}
`;
export function finished(d,confirmed=false){
  const a=audit(d);
  if(!a.ok||confirmed!==true)throw Error("请完成检查并确认当前版本。");
  const theme=Object.hasOwn(THEMES,d.theme)?d.theme:"pine";
  const inner=article(d,a,false);
  if(inner.includes("<aside>"))throw Error("请重新选择损坏的图片。");
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)}</title>
<style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;background:#fff}article{max-width:640px;margin:auto;padding:clamp(25px,6vw,60px) 20px}${paperCSS}</style></head><body>
<article class="paper ${theme}">${inner}</article></body></html>`;
}
export function plainText(d,a){
  return [d.title,d.author,...a.parts.map(p=>p.type==="image"?p.alt:(p.type==="li"?p.bullet+" ":"")+p.text)].filter(Boolean).join("\n\n");
}
