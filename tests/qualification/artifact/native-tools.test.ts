import assert from "node:assert/strict";
import { dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isProcessRuntimeError } from "node-or-bun";
import { runFile } from "./native-tools.ts";

const fixture = fileURLToPath(new URL("./finite-command-fixture.ts", import.meta.url));
const options = { cwd: dirname(fixture), timeout: 30_000 };

test("finite qualification commands preserve exact environment, cwd and separate text captures", async () => {
  const result = await runFile(process.execPath, [fixture, "report"],
    { ...options, env: { EF_FINITE_VALUE: "set", OMITTED: undefined } });
  assert.deepEqual(JSON.parse(result.stdout), { cwd: options.cwd, value: "set", path: null, omitted: null });
  assert.equal(result.stderr, "fixture-diagnostic");
});

test("ordinary nonzero exit remains distinct from a runtime failure without logging captured content", async () => {
  await assert.rejects(runFile(process.execPath, [fixture, "nonzero"], options), (error: unknown) => {
    assert.ok(error instanceof Error && !isProcessRuntimeError(error));
    assert.ok("code" in error && error.code === 7 && "signal" in error && error.signal === null);
    assert.ok("killed" in error && error.killed === false);
    assert.ok("stdout" in error && error.stdout === "private-fixture-output");
    assert.ok("stderr" in error && error.stderr === "private-fixture-diagnostic");
    assert.ok(!Object.keys(error).includes("stdout") && !Object.keys(error).includes("stderr"));
    assert.ok(!JSON.stringify(error).includes("private-fixture"));
    assert.ok(!error.message.includes(fixture) && !error.message.includes("private-fixture"));
    return true;
  });
});

test("finite qualification commands retain strict UTF8 and the caller's bounded capture", async () => {
  for (const [mode, code] of [["invalid-utf8", "invalid-output"], ["overflow", "output-limit"]] as const) {
    await assert.rejects(runFile(process.execPath, [fixture, mode], { ...options, maxBuffer: 32 }),
      (error: unknown) => isProcessRuntimeError(error) && error.code === code);
  }
});

test("the shared deadline settles and terminates the actual child before rejection", async () => {
  await assert.rejects(runFile(process.execPath, [fixture, "timeout"], { ...options, timeout: 5_000, maxBuffer: 1_024 }),
    (error: unknown) => {
      assert.ok(isProcessRuntimeError(error) && error.code === "timeout");
      assert.equal(error.facts.incompleteCustody, false);
      assert.ok(error.facts.observedExit !== null && error.output !== null);
      assert.match(error.output.stdout, /^[1-9][0-9]*$/u);
      const pid = Number(error.output.stdout);
      assert.ok(Number.isSafeInteger(pid));
      assert.throws(() => process.kill(pid, 0),
        (failure: unknown) => failure instanceof Error && "code" in failure && failure.code === "ESRCH");
      return true;
    });
});
