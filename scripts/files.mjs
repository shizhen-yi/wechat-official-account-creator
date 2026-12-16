import {constants, promises as fs} from "node:fs";
import {createHash} from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {allowed} from "./allowed.mjs";
import {pins} from "./pins.mjs";
import {OfflineError} from "./guards.mjs";

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const unsafe = () => { throw new OfflineError("UNSAFE_FILE", "样例目录含不受支持的链接、格式或文件大小，请重新解压。"); };

// Only call with a constant relative name from the application’s allowlist.
export async function readFixed(relative) {
  if (!allowed.includes(relative)) unsafe();
  if (!/^[\w./\u4e00-\u9fff-]+$/.test(relative) || relative.startsWith("/") || relative.split("/").some(x=>!x || x===".." || x===".")) unsafe();
  const parts = relative.split("/");
  let current=ROOT;
  for (const part of parts.slice(0,-1)) {
    current=path.join(current,part);
    if (!(await fs.lstat(current)).isDirectory()) unsafe();
  }
  const file=path.join(ROOT,relative);
  const st=await fs.lstat(file);
  if (!st.isFile() || st.nlink!==1 || st.size>2_000_000 || await fs.realpath(file)!==file) unsafe();
  const handle=await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const check=await handle.stat();
    if (st.dev!==check.dev || st.ino!==check.ino || st.size!==check.size) unsafe();
    return await handle.readFile();
  } finally { await handle.close(); }
}
export async function loadExample(skipPhoto=false) {
  const map={};
  for (const [name,expected] of Object.entries(pins)) {
    if(skipPhoto===true && name==="photo.png") continue;
    let bytes;
    try { bytes=await readFixed("examples/life-story/"+name); }
    catch(err) {
      if(err.code!=="ENOENT") throw err;
      throw new OfflineError(name.endsWith(".png")?"MISSING_ASSET":"MISSING_SAMPLE","缺少 "+name+"，请从原始样例补回。");
    }
    if(sha(bytes)!==expected) throw new OfflineError("SAMPLE_CHANGED",name+" 与随包样例不一致，请重新解压后重试。");
    map[name]=bytes;
  }
  return map;
}

// Allocate a fresh directory per run. Never follow a user-chosen output path or overwrite older reports.
export async function savePreview(html,report) {
  const folder=await fs.mkdtemp(path.join(ROOT,"preview-"));
  try {
    await fs.writeFile(path.join(folder,"review.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});
    await fs.writeFile(path.join(folder,"index.html"),html,{flag:"wx",mode:0o600});
    return path.basename(folder)+"/index.html";
  } catch(error) {
    await fs.rm(folder,{recursive:true,force:true}).catch(()=>{});
    throw error;
  }
}
