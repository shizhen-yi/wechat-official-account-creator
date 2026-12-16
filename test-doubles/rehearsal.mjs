// In-memory test double only. No adapters, secrets, real IDs, timers or persistence.
import {createHash} from "node:crypto";
const hash=obj=>createHash("sha256").update(JSON.stringify(obj)).digest("hex");
const reject=code=>{throw Object.assign(new Error(code),{code});};
const copy=structuredClone;
const routes=new Set(["article","followers"]);
export const example=()=>({
  alias:"demo",identity:"sample-A",target:"page-1",remoteRevision:1,
  text:"合成稿",reviewed:true,cover:"ochre",assets:["ochre","pine"],group:["first"],theme:"pine"
});
export function memory(){
  return {sequence:0,entries:[],calls:[]};
}
const pending=new Set(["reserved","accepted","awaiting","unknown"]);
export class Rehearsal {
  #store; #doc; #generation=0; #permit;
  constructor(store,document=example()){
    this.#store=store;
    this.#doc=copy(document);
  }
  change(delta){
    Object.assign(this.#doc,copy(delta));
    this.refuse();
  }
  refuse(){this.#permit=null;this.#generation++;}
  #scope(route){
    if(!routes.has(route))reject("BAD_ROUTE");
    const d=this.#doc;
    if(!d.identity||d.identity!==d.boundIdentity||!d.reviewed)reject("UNVERIFIED");
    if(d.group.length!==1)reject("WHOLE_GROUP_REQUIRED");
    return hash([d,this.#generation,route,route==="followers"?"all":"none"]);
  }
  approve(route,now=0){
    const scope=this.#scope(route);
    this.#permit={id:++this.#store.sequence,scope,until:now+60};
    return this.#permit.id;
  }
  submit(route,id,result,now=0){
    const scope=this.#scope(route);
    const p=this.#permit;
    if(!p||p.id!==id||scope!==p.scope||now>=p.until)reject("STALE");
    this.refuse();
    const s=this.#store,d=this.#doc;
    const prev=s.entries.find(entry=>entry.identity===d.identity && entry.target===d.target &&
      (pending.has(entry.state)||entry.state==="completed"));
    if(prev)reject("TARGET_LOCKED");
    if(result==="disk-error")reject("NO_RECORD");
    // Reserve the shared target before recording one simulated side effect.
    const operation={id:++s.sequence,identity:d.identity,target:d.target,scope,route,state:"reserved",first:now};
    s.entries.push(operation);
    if(result==="crash")return copy(operation);
    s.calls.push({kind:"intent",id:operation.id,route});
    if(["accepted","timeout","admin"].includes(result)){
      operation.job="job-"+operation.id;
      operation.state=result==="admin"?"awaiting":"accepted";
    }else if(result==="refused")operation.state="failed";
    else operation.state="unknown";
    return copy(operation);
  }
  resume(id,observation){
    const op=this.#store.entries.find(e=>e.id===id);
    if(!op||op.identity!==this.#doc.identity||op.identity!==this.#doc.boundIdentity)reject("WRONG_IDENTITY");
    if(!pending.has(op.state))return copy(op);
    if(!op.job)reject("MANUAL_INSPECTION");
    this.#store.calls.push({kind:"lookup",id:op.id,job:op.job});
    if(observation==="done")op.state="completed";
    else if(observation==="rejected")op.state="failed";
    else if(observation!=="pending")op.state="unknown";
    return copy(op);
  }
}
export function fixture(store=memory()){
  return new Rehearsal(store,{...example(),boundIdentity:"sample-A"});
}
