import assert from "node:assert/strict";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { execPath, env } from "node:process";
import { runFile, sha256 } from "./native-tools.ts";
import { withPostgres } from "./project-postgres.ts";
import type { IsolatedTitleInputs } from "../../fixtures/packaged-artifact/title-chain-inputs.ts";

/** Caller supplies a fresh closed copy of the qualified installed Title0.5 history Host. */
export async function qualifyTitleCleanupRestart(input: {
  readonly repository: string;
  readonly host: string;
  readonly temporary: string;
  readonly bin: string;
  readonly title: IsolatedTitleInputs;
  readonly reviewedAdapter: { readonly path: string; readonly digest: `sha256:${string}` };
}) {
  const root = join(input.temporary, "title-r6-state");
  const database = join(input.temporary, "title-r6-database");
  await mkdir(root, { mode: 0o700 });
  await mkdir(database);
  for (const name of ["scratch", "journal", "verification"]) await mkdir(join(root, name));
  const rewrite = (source: string) => source
    .replaceAll('"../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js"', '"./run-title-adapter.js"')
    .replaceAll('"../../../tests/fixtures/packaged-artifact/title-chain-inputs.js"', '"../src/title-chain-inputs.js"')
    .replaceAll('"../chain-', '"../src/chain-').replaceAll('"../project-', '"../src/project-');
  const adapter = await readFile(input.reviewedAdapter.path);
  assert.equal(sha256(adapter), input.reviewedAdapter.digest);
  assert.equal(sha256(await readFile(join(input.host, "qualification/run-title-adapter.ts"))), input.reviewedAdapter.digest);
  const factory = rewrite(await readFile(join(input.repository, "fixtures/composed-review-consumer/qualification/title-recovery.ts"), "utf8"));
  assert.equal(await readFile(join(input.host, "qualification/title-recovery.ts"), "utf8"), factory,
    "Reuse the already qualified durable owner factory without overwriting it");
  const worker = rewrite(await readFile(join(input.repository, "fixtures/composed-review-consumer/qualification/title-cleanup-restart-consumer.ts"), "utf8"));
  await writeFile(join(input.host, "qualification/title-cleanup-restart-consumer.ts"), worker, {flag: "wx"});
  await writeFile(join(input.host, "qualification/r6-entry.ts"),
    'import {readFile} from "node:fs/promises";\n' +
    'import {fstatSync,statSync,readdirSync} from "node:fs";\n' +
    'import {observeTitleCleanupRestart} from "./title-cleanup-restart-consumer.js";\n' +
    'import {assertInstalledProjectCleanupModes} from "./project-cleanup-controls.js";\n' +
    'import type {TitleRecoveryInput} from "./title-recovery.js";\n' +
    'const input=JSON.parse(await readFile(process.argv[2]!,"utf8")) as TitleRecoveryInput;\n' +
    'const phase=process.argv[3];if(phase!=="fault"&&phase!=="recover"&&phase!=="cleanup")throw new Error("phase");\n' +
    'const root=' + JSON.stringify(root) + ';\n' +
    'if(phase==="fault")await (await import("node:fs/promises")).writeFile(root+"/cleanup-modes.json",JSON.stringify(await assertInstalledProjectCleanupModes(root)),{flag:"wx"});\n' +
    'const lock=statSync(root+"/r6-owner.lock",{bigint:true});\n' +
    'const fds=readdirSync("/proc/self/fd").map(Number).filter(fd=>{try{const s=fstatSync(fd,{bigint:true});return s.dev===lock.dev&&s.ino===lock.ino}catch{return false}});\n' +
    'if(fds.length!==1)throw new Error("lock");\n' +
    'const result=await observeTitleCleanupRestart(input,root,phase,fds[0]!);if(result!==undefined)console.log(JSON.stringify(result));\n', {flag: "wx"});
  await writeFile(join(input.host, "qualification/r6.tsconfig.json"), JSON.stringify({
    compilerOptions: {target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", types: ["node"], strict: true,
      noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, rootDir: "..", outDir: "../r6-output", noEmitOnError: true},
    files: ["r6-entry.ts"],
  }), {flag: "wx"});
  const retainedFailure = async (phase: string, cause: unknown) => {
    const value = cause !== null && typeof cause === "object" ? cause : {};
    const output = (key: string) => {
      const text: unknown = Reflect.get(value, key);
      return typeof text === "string" ? text.slice(0, 65536) : "";
    };
    await writeFile(join(root, `${phase}.failure.json`), JSON.stringify({phase, stdout: output("stdout"), stderr: output("stderr")}), {mode: 0o600});
  };
  try {
    const compiled = await runFile(execPath, [join(input.host, "node_modules/typescript/bin/tsc"), "--project", "qualification/r6.tsconfig.json", "--listFiles"],
      {cwd: input.host, timeout: 60000, maxBuffer: 1048576});
    const sources = compiled.stdout.trim().split(/\r?\n/u);
    assert.ok(sources.includes(join(input.host, "qualification/project-cleanup-controls.ts")));
    assert.ok(sources.every(path => path.startsWith(input.host + "/")), "R6 compiler closure must remain inside installed Host");
    await writeFile(join(root, "compiler-inputs.json"), JSON.stringify(sources));
  } catch (cause) { await retainedFailure("compile", cause); throw cause; }
  await writeFile(join(root, "r6-owner.lock"), "", {flag: "wx", mode: 0o600});
  return withPostgres(input.bin, database, async socket => {
    const title = {...input.title, scratchRoot: join(root, "scratch"), cleanupJournalRoot: join(root, "journal"), stagingRoot: join(root, "verification")};
    const path = join(root, "input.json");
    await writeFile(path, JSON.stringify({title, socket, bin: input.bin, root}), {flag: "wx", mode: 0o600});
    const phase = async (name: "fault" | "recover" | "cleanup") => {
      try {
        const result = await runFile("flock", ["--no-fork", "--nonblock", "--conflict-exit-code=73", join(root, "r6-owner.lock"),
          execPath, "r6-output/qualification/r6-entry.js", path, name], {cwd: input.host, timeout: 60000, maxBuffer: 1048576});
        await writeFile(join(root, name + ".stdout"), result.stdout);
        assert.equal(result.stderr, "");
        return JSON.parse(name === "fault" ? await readFile(join(root, "original-lmu-debt.json"), "utf8") : result.stdout) as {pid: number};
      } catch (cause) { await retainedFailure(name, cause); throw cause; }
    };
    try {
      const first = await phase("fault");
      const second = await phase("recover");
      assert.notEqual(first.pid, second.pid);
      const original = JSON.parse(await readFile(join(root,"original-lmu-debt-evidence.json"),"utf8")) as unknown;
      const recovered = JSON.parse(await readFile(join(root,"recovered-evidence.json"),"utf8")) as unknown;
      const cleanupModes: unknown = JSON.parse(await readFile(join(root, "cleanup-modes.json"), "utf8"));
      const evidence = {schemaVersion:1,original,recovered,cleanupModes};
      const auditBytes = JSON.stringify(evidence);
      assert.ok(Buffer.byteLength(auditBytes,"utf8") <= 65536,"R6 audit export must stay bounded");
      const artifactDirectory = env.EF_QUALIFICATION_ARTIFACT_DIR;
      if(artifactDirectory !== undefined) {
        assert.ok(isAbsolute(artifactDirectory)); await mkdir(artifactDirectory,{recursive:true});
        await writeFile(join(artifactDirectory,"title-r6-cleanup-restart.json"),auditBytes,{flag:"wx",mode:0o600});
      }
      return {status: "passed", faultPid: first.pid, recoveryPid: second.pid,
        originalDigest: sha256(await readFile(join(root, "original-lmu-debt.json"))), reportDigest: sha256(await readFile(join(root, "recovered.json"))), evidence, root};
    } catch (cause) {
      // The separate operator phase only reconciles the exact retained obligations.
      // It never opens a Host or retries the original business operation.
      const pending = join(root, "journal/pending");
      let obligations: readonly string[] = [];
      try { obligations = await readdir(pending); }
      catch (journalCause) {
        if (!(journalCause instanceof Error && "code" in journalCause && journalCause.code === "ENOENT")) await retainedFailure("journal-unresolved", journalCause);
      }
      if (obligations.length !== 0) {
        try { await phase("cleanup"); }
        catch (cleanupCause) { await retainedFailure("cleanup-unresolved", cleanupCause); }
      }
      throw cause;
    }
  });
}
