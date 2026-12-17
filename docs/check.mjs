// Run with Node.js. Synthetic text only. No model calls or dependencies.
import assert from "node:assert/strict";

const source = "The harbor clock rings at dawn.";
const required = "The harbor clock rings at dawn";
const fold = text => text.replace(/\s+/gu, " ");
const rows = [
  ["Original", source, true,true,true],
  ["Deleted word", "The harbor rings at dawn.", false,false,false],
  ["Punctuation", "The harbor clock rings at dawn?", false,true,false],
  ["Line break", "The harbor clock rings at dawn.\n", false,true,false],
  ["Line wrap", "The harbor clock\nrings at dawn.", false,false,true],
];
for (const [label,draft,...expected] of rows) {
  const result = [draft === source, draft.includes(required), fold(draft) === fold(source)];
  assert.deepEqual(result, expected, label);
  console.log(label, ...result.map(x => x?"yes":"no"));
}
for (const [draft,phrase] of [
  ["The lantern is not safe after rain.", "safe after rain"],
  ["雨后不能安全使用这盏灯。","安全使用这盏灯"],
]) {
  assert(draft.includes(phrase));
  console.log("Phrase found. Check the surrounding claim:",draft);
}
