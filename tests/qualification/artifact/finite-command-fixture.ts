import assert from "node:assert/strict";

const mode = process.argv[2];
if (mode === "report") {
  process.stdout.write(JSON.stringify({ cwd: process.cwd(), value: process.env.EF_FINITE_VALUE ?? null,
    path: process.env.PATH ?? null, omitted: process.env.OMITTED ?? null }));
  process.stderr.write("fixture-diagnostic");
} else if (mode === "nonzero") {
  process.stdout.write("private-fixture-output");
  process.stderr.write("private-fixture-diagnostic");
  process.exitCode = 7;
} else if (mode === "invalid-utf8") {
  process.stdout.write(Buffer.from([0xff]));
} else if (mode === "overflow") {
  process.stdout.write("x".repeat(33));
} else {
  assert.equal(mode, "timeout");
  process.stdout.write(String(process.pid));
  setInterval(() => {}, 60_000);
}
