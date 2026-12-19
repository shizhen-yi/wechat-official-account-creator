import test from "node:test";
import assert from "node:assert/strict";
import {audit, empty, insertionCandidates} from "../studio/core.mjs";
import {evaluateContent} from "../skills/wechat-official-account-creator/scripts/content-quality.mjs";

const intro = "---\ntitle: Fees\nsummary: Review\n---\n" +
  "The desk records the amount on the invoice and asks the author to verify the original wording.\n";
function check(body, quote, status) {
  const form = {...empty(), title:"Fees", body, quote};
  const review = audit(form);
  const report = evaluateContent({
    markdown:intro+body,
    brief:{thesis:"Check the amount",audience:"Editors",mustKeepVerbatim:[quote]}
  });
  const pass = status === "exact" || status === "mixed";
  assert.equal(review.ok,pass);
  assert.equal(report.success,pass);
  assert.equal(review.matches.length,Number(pass));
  assert.equal(review.issues.some(i=>i.code==="PARTIAL_NUMBER"),status==="partial");
  assert.equal(review.warnings.some(i=>i.code==="MIXED_NUMBER"),status==="mixed");
  assert.equal(report.warnings.some(i=>i.name==="mustKeep:"+quote),status==="mixed");
  assert.equal(form.body,body);
  if(status==="partial")assert.deepEqual(insertionCandidates(body,quote),[]);
  return review;
}
for (const [body, quote, status] of [
  ["Balance −5 dollars","5 dollars","partial"],
  ["Balance -5 dollars","-5 dollars","exact"],
  ["Balance +5 dollars","5 dollars","partial"],
  ["Balance 15 dollars","5 dollars","partial"],
  ["余额为－５元","５元","partial"],
  ["余额为５．２元","５","partial"],
  ["Price 1,005 dollars","005 dollars","partial"],
  ["Total 30,000","Total 30","partial"],
  ["Total 30.50","Total 30","partial"],
  ["Total 30. Next day","Total 30","exact"],
  ["Total 30, next day","30","exact"],
  ["المبلغ ١٢٥","٥","partial"],
  ["Price −$15","$15","partial"],
  ["Price 𝟵𝟱","𝟱","partial"],
  ["Balance: 5 dollars, then −5 dollars","5 dollars","mixed"],
  ["Balance: −5 dollars, then 5 dollars","5 dollars","mixed"],
  ["Balance: −5 dollars","dollars","exact"],
  ["Balance: 50 dollars","10 dollars","missing"]
]) test(quote+" in "+body+" → "+status,()=>check(body,quote,status));

test("the editor links to the intact amount and flags the other paragraph",()=>{
  const result=check("余额 15 元\n返还 5 元","5 元","mixed");
  assert.equal(result.matches[0].index,1);
  assert.equal(result.warnings.find(x=>x.code==="MIXED_NUMBER").at.start,0);
});
test("formatting cannot hide an adjacent sign in the editor",()=>{
  const result=audit({...empty(),title:"Fees",body:"余额 −**5 元**",quote:"5 元"});
  assert.equal(result.issues[0].code,"PARTIAL_NUMBER");
});
