import {readFixed} from "./files.mjs";
import {cli,invalid,OfflineError} from "./guards.mjs";
export async function validateSkill(){
  const dir="skills/wechat-official-account-creator/";
  const skill=(await readFixed(dir+"SKILL.md")).toString();
  const ui=(await readFixed(dir+"agents/openai.yaml")).toString();
  const profile=JSON.parse(await readFixed("config/profile.example.json"));
  const config=JSON.parse(await readFixed("config/publish.example.json"));
  if(!skill.includes("name: wechat-official-account-creator")||!skill.includes("node scripts/demo.mjs")||
    !ui.includes("$wechat-official-account-creator")||!ui.includes("离线")||!skill.includes("暂不发布")||
    config.mode!=="offline-only"||config.defaultTerminalState!=="preview"||config.externalActions.length||
    profile.publishingDefaults.defaultTerminalState!=="preview")throw new OfflineError("METADATA","请核对离线入口和默认状态。");
  return {ok:true,mode:"offline",terminalState:"preview"};
}
await cli(async()=>{ if(process.argv.length!==2) invalid(); console.log(JSON.stringify(await validateSkill())); });
