import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { constants, tmpdir } from "node:os";
import { join } from "node:path";
import { arch, execPath, kill, platform } from "node:process";
import test from "node:test";
import { ArtifactError, ArtifactNativeCommandError, type ArtifactNativeCommandFacts } from "../src/features/verified-artifact/contracts.ts";
import { command } from "../src/features/verified-artifact/native.ts";

assert.equal(platform, "linux", "Native process custody qualification selects Linux x64");
assert.equal(arch, "x64", "Native process custody qualification selects Linux x64");

// These literal Node programs are intentional process-behavior fixtures. They
// exercise command custody and do not impersonate ORAS/Cosign qualification.
const recordPid = 'import { closeSync, writeFileSync } from "node:fs"; writeFileSync(process.argv[1], String(process.pid));';
const retainProcess = 'setInterval(() => {}, 1000);';
const privateText = "PRIVATE_NATIVE_COMMAND_CONTENT";
const noIntervention = { spawnCode: null, deadlineExceeded: false, outputLimitExceeded: false,
  stdinFailed: false, terminationSignalSent: false } as const;

function safeFailure(expected: ArtifactNativeCommandFacts, code: "artifact.tool" | "artifact.transport" | "artifact.signature",
  privateValues: readonly string[]) {
  return (error: unknown): boolean => {
    assert.ok(error instanceof ArtifactError && error instanceof ArtifactNativeCommandError);
    assert.equal(error.code, code);
    assert.equal(error.message, "Native artifact command did not complete successfully");
    assert.deepEqual(error.facts, expected);
    assert.ok(Object.isFrozen(error.facts));
    assert.deepEqual(Object.getOwnPropertyNames(error).sort(), ["code", "facts", "message", "name", "stack"]);
    const exposed = JSON.stringify(Object.getOwnPropertyDescriptors(error));
    for (const value of [privateText, ...privateValues]) {
      assert.ok(!exposed.includes(value), "Public error properties must not disclose native inputs, output or paths");
    }
    return true;
  };
}

for (const kind of ["stdin", "timeout", "output-limit", "nonzero-exit", "external-signal"] as const) {
  test(`native command ${kind} failure settles only after its process has terminated`, { timeout: 10_000 }, async context => {
    const directory = await mkdtemp(join(tmpdir(), "ef-command-test-"));
    context.after(() => rm(directory, { recursive: true, force: true }));
    const pidFile = join(directory, "pid");
    const source = recordPid + 'process.stderr.write(' + JSON.stringify(privateText) + ');' +
      (kind === "stdin" ? "closeSync(0);" : kind === "timeout" ? 'process.on("SIGTERM", () => {});' :
        kind === "output-limit" ? 'process.stdout.write("x".repeat(8192));' :
          kind === "nonzero-exit" ? 'process.stdout.write(' + JSON.stringify(privateText) + '); process.exit(7);' :
            'process.kill(process.pid, "SIGKILL");') + retainProcess;
    const code = kind === "nonzero-exit" ? "artifact.signature" : "artifact.transport";
    await assert.rejects(command(execPath, ["--input-type=module", "-e", source, pidFile],
      kind === "timeout" ? 500 : 5_000, 1024, code, kind === "stdin" ? Buffer.alloc(1024 * 1024) : undefined),
    safeFailure({ ...noIntervention,
      exitCode: kind === "nonzero-exit" ? 7 : null,
      signal: kind === "nonzero-exit" ? null : constants.signals.SIGKILL,
      deadlineExceeded: kind === "timeout", outputLimitExceeded: kind === "output-limit", stdinFailed: kind === "stdin",
      terminationSignalSent: kind === "stdin" || kind === "timeout" || kind === "output-limit",
    }, code, [execPath, source, pidFile, directory, "xxxx"]));
    const pid = Number(await readFile(pidFile, "utf8"));
    assert.ok(Number.isSafeInteger(pid) && pid > 0);
    assert.throws(() => kill(pid, 0), (error: unknown) => error instanceof Error && "code" in error && error.code === "ESRCH",
      "Rejected command must have physically exited before the caller can release staging");
  });
}

test("native launch failures retain only allowlisted codes and no negative process status", async context => {
  const directory = await mkdtemp(join(tmpdir(), "ef-command-test-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  for (const spawnCode of ["ENOENT", "EACCES"] as const) {
    const executable = join(directory, privateText + "-" + spawnCode);
    if (spawnCode === "EACCES") await writeFile(executable, "not executable", { mode: 0o600 });
    await assert.rejects(command(executable, [privateText], 5_000, 1024, "artifact.tool"),
      safeFailure({ ...noIntervention, exitCode: null, signal: null, spawnCode }, "artifact.tool", [executable, directory]));
  }
});

test("the existing native owner preserves exact binary stdin and stdout on success", async () => {
  const bytes = Buffer.from([0, 255, 128, 192, 175, 10]);
  const output = await command(execPath, ["--input-type=module", "-e", "process.stdin.pipe(process.stdout);"],
    5_000, 1024, "artifact.transport", bytes);
  assert.deepEqual(output, bytes);
});
