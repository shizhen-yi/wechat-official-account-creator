import test from "node:test";
import assert from "node:assert/strict";
import {build} from "../scripts/bundle.mjs";
import {packaged} from "../scripts/allowed.mjs";
import {zip} from "../scripts/archive.mjs";
import {readFixed,sha} from "../scripts/files.mjs";

test("two independent builds have identical bytes and exact entry set",async()=>{
  const a=await build(),b=await build();
  assert.equal(sha(a),sha(b));
  let start=0;
  const entries=new Map();
  while(a.readUInt32LE(start)===0x04034b50){
    const size=a.readUInt32LE(start+18);
    const length=a.readUInt16LE(start+26);
    const name=a.subarray(start+30,start+30+length).toString();
    const payload=start+30+length;
    entries.set(name,a.subarray(payload,payload+size));
    start=payload+size;
  }
  assert.deepEqual([...entries.keys()],[...packaged,"SHA256SUMS"]);
  assert.equal(a.readUInt32LE(start),0x02014b50);
  const lines=entries.get("SHA256SUMS").toString().trim().split("\n");
  for(const line of lines) {
    const [digest,file]=line.split("  ");
    assert.equal(digest,sha(entries.get(file)));
  }
  assert.equal(lines.length,packaged.length);
  for(const file of packaged){
    if(file!=="package.json")assert.equal(sha(entries.get(file)),sha(await readFixed(file)));
    assert.ok(!file.includes("pipeline")&&!file.includes("bootstrap"));
  }
  for(const name of Object.values(JSON.parse(entries.get("package.json")).scripts))
    assert.ok(entries.has(name.split(" ")[1]));
});
test("unsafe archive paths and duplicate names are rejected",()=>{
  for(const path of ["/root","../outside","./nested",".hidden","a//b","a/..","x\\y"])
    assert.throws(()=>zip([[path,Buffer.alloc(1)]]));
  assert.throws(()=>zip([["a",Buffer.alloc(1)],["a",Buffer.alloc(1)]]));
});
