#!/usr/bin/env node
import {promises as fs} from "node:fs";
import path from "node:path";
import {ROOT,readFixed,sha} from "./files.mjs";
import {packaged} from "./allowed.mjs";
import {snapshot} from "./snapshot.mjs";
import {cli,invalid,OfflineError} from "./guards.mjs";
import {zip} from "./archive.mjs";
import {check} from "./check.mjs";
import {isMain} from "./entry.mjs";

export const name="wechat-creator-0.1.0-preview.2-offline.zip";
export async function build(){
  const entries=[];
  for(const file of packaged) {
    let bytes=await readFixed(file);
    if(sha(bytes)!==snapshot[file]) throw new OfflineError("UNREVIEWED_CHANGE","分发清单校验失败，请复核源文件。");
    if(file==="package.json") {
      const manifest=JSON.parse(bytes);
      manifest.scripts.test="node scripts/check.mjs";
      delete manifest.scripts["validate:skill"];
      delete manifest.scripts.bundle;
      manifest.files=["index.html","README.en.md","docs/","scripts/","examples/","skills/","README.md","LICENSE","SECURITY.md","ASSETS.md","CHANGELOG.md","preview.html"];
      bytes=Buffer.from(JSON.stringify(manifest,null,2)+"\n");
    }
    entries.push([file,bytes]);
  }
  await check();
  const index=entries.map(([file,b])=>sha(b)+"  "+file+"\n").join("");
  return zip([...entries,["SHA256SUMS",Buffer.from(index)]]);
}
if(isMain(import.meta.url)) await cli(async()=>{
  if(process.argv.length!==2) invalid();
  const bytes=await build();
  const folder=await fs.mkdtemp(path.join(ROOT,"release-"));
  try {
    await fs.writeFile(path.join(folder,name),bytes,{flag:"wx"});
    await fs.writeFile(path.join(folder,"SHA256SUMS"),sha(bytes)+"  "+name+"\n",{flag:"wx"});
    console.log(JSON.stringify({archive:path.basename(folder)+"/"+name,sha256:sha(bytes)}));
  } catch(e) {
    await fs.rm(folder,{recursive:true,force:true}).catch(()=>{});
    throw e;
  }
});
