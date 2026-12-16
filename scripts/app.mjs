import {HELP, parse, cli, closed} from "./guards.mjs";
import {review} from "./review.mjs";
import {render} from "./render.mjs";
import {savePreview,sha} from "./files.mjs";

export async function execute(args) {
  if (!args || typeof args!=="object" || !Object.hasOwn(args,"action") ||
      !Object.keys(args).every(key => key==="action" || key==="scenario")) closed();
  const {action,scenario}=parse([args.action,...(args.scenario===undefined?[]:["--case",args.scenario])]);
  if (action==="help") return {help:HELP};
  if (action==="doctor") return {mode:"offline",node:process.version,accountAccess:false,externalRequests:0,terminalState:"preview"};
  const model=await review(scenario);
  if(action==="quality") return model.report;
  const html=render(model);
  const report={...model.report,previewSha256:sha(html)};
  return {...report,preview:await savePreview(html,report)};
}
export const main=argv=>cli(async()=>{
  const res=await execute(parse(argv));
  console.log(res.help ?? JSON.stringify(res,null,2));
});
