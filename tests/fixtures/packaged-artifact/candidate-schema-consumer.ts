import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateCandidateEnvelope } from "./candidate-admission.js";

const vectors = JSON.parse(readFileSync(new URL("../candidate-vectors.json", import.meta.url), "utf8")) as {
  cases: readonly { readonly id: string; readonly expect: string; readonly failure?: string; readonly value: unknown }[];
};
for (const item of vectors.cases) {
  assert.equal(validateCandidateEnvelope(item.value), item.expect === "accept", item.id);
  if (item.failure !== undefined) assert.ok(validateCandidateEnvelope.errors?.some(error => error.keyword === item.failure), item.id);
}
const base = vectors.cases.find(item => item.expect === "accept")?.value;
assert.ok(base !== null && typeof base === "object");
assert.equal(validateCandidateEnvelope({ ...base, id: "a".repeat(128) }), true);
assert.equal(validateCandidateEnvelope({ ...base, id: "a".repeat(129) }), false);
assert.ok(validateCandidateEnvelope.errors?.some(error => error.keyword === "maxLength"));
for (const length of [128, 129]) {
  // The ID pattern rejects astral characters independently. Its maxLength error
  // still distinguishes code points from UTF-16 units, exercising the exact helper.
  assert.equal(validateCandidateEnvelope({ ...base, id: "a".repeat(length - 1) + "😀" }), false);
  assert.equal(validateCandidateEnvelope.errors?.some(error => error.keyword === "maxLength"), length > 128);
}
console.log(JSON.stringify({ vectors: vectors.cases.length, asciiBoundaries: 2, unicodeBoundaries: 2 }));
