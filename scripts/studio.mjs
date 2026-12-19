import {createHash} from "node:crypto";
import {loadExample,readFixed} from "./files.mjs";
import {importText} from "../studio/core.mjs";
import {isMain} from "./entry.mjs";
import {cli,invalid} from "./guards.mjs";

const text=async file=>(await readFixed("studio/"+file)).toString("utf8");
const digest=value=>createHash("sha256").update(value).digest("base64");

export async function studio(){
  const files=await loadExample();
  const sample=importText(files["article.md"].toString());
  const b=JSON.parse(files["brief.json"]);
  sample.quote=b.mustKeepVerbatim.join("\n");
  sample.ban=b.forbiddenClaims.join("\n");
  sample.details=b.viewpointKeywords.join("\n");
  sample.images=["cover.png","photo.png"].map(key=>({key,src:"data:image/png;base64,"+files[key].toString("base64")}));
  const code=await Promise.all(["core.mjs","media.mjs","ui.js","transfer.js"].map(text));
  const dependency='import {inspectQuote} from "../scripts/quote.mjs";';
  if(!code[0].startsWith(dependency))throw Error("Missing quote helper import");
  code[0]=(await readFixed("scripts/quote.mjs")).toString("utf8")+code[0].slice(dependency.length);
  const js='"use strict";\n(()=>{\nconst SAMPLE='+JSON.stringify(sample).replaceAll("<","\\u003c")+";\n"+code.join("\n").replace(/^export /gm,"")+"\n})();";
  if(/<\/script/i.test(js))throw Error("unsafe script terminator");
  const {paperCSS}=await import("../studio/core.mjs");
  const css=paperCSS+"\n"+await text("ui.css");
  const replace={JS:js,JS_HASH:digest(js),CSS:css,CSS_HASH:digest(css)};
  return (await text("page.html")).replace(/\{\{(JS|JS_HASH|CSS|CSS_HASH)\}\}/g,(_,key)=>replace[key]);
}
if(isMain(import.meta.url))await cli(async()=>{
  if(process.argv.length!==2)invalid();
  process.stdout.write(await studio());
});
