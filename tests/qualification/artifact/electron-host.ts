import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, sep } from "node:path";
import { arch, env, execPath, platform } from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runFile, runNativeFile, sha256, type selectedTools } from "./native-tools.ts";
import type { createRegistryFixture } from "./registry-fixture.ts";

type Registry = Awaited<ReturnType<typeof createRegistryFixture>>;
type Tools = Awaited<ReturnType<typeof selectedTools>>;
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const electronRelease = Object.freeze({
  version: "45.5.0",
  node: "24.22.3",
  archiveDigest: "sha256:36b44cd0c3d355ee74557bea2353e4539f96e1a09733a52a052bd093134a6142",
  executableDigest: "sha256:7daeab5c35ae8416f7aa05fd9a0401e4482ead8316b43c571ec503ffa8aabcc6",
});

/** TEST oracle only: observe normal process removal; this creates no supervisor or kill route. */
async function assertTerminated(pid: number): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt++) {
    try { process.kill(pid, 0); }
    catch (error) {
      assert.ok(error instanceof Error && "code" in error && error.code === "ESRCH",
        "Only actual process absence satisfies termination evidence");
      return;
    }
    await delay(25);
  }
  assert.fail("Electron process remained after normal close: " + pid);
}

export async function qualifyElectronHost(
  repository: string, temporary: string, directory: string, registry: Registry, tools: Tools, source: string,
) {
  assert.equal(platform, "linux");
  assert.equal(arch, "x64");
  const executable = env.EF_ELECTRON_PATH;
  assert.ok(executable !== undefined && isAbsolute(executable), "Set EF_ELECTRON_PATH to the selected official executable");
  assert.ok(env.DISPLAY, "The selected Desktop qualification requires its real Xvfb display");
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined, "This campaign must execute Electron, not its Node-only mode");
  const executableStat = await lstat(executable);
  assert.ok(executableStat.isFile() && !executableStat.isSymbolicLink());
  const executableDigest = sha256(await readFile(executable));
  assert.equal(executableDigest, electronRelease.executableDigest);
  const sandbox = await lstat(join(dirname(executable), "chrome-sandbox"));
  assert.ok(sandbox.isFile() && !sandbox.isSymbolicLink());
  assert.equal(sandbox.uid, 0, "The official sandbox helper must be owned by root");
  assert.equal(sandbox.mode & 0o7777, 0o4755, "The official sandbox helper must retain its required mode");

  const fixtures = join(repository, "tests", "fixtures", "packaged-artifact");
  const project = join(directory, "electron-host");
  const output = join(project, "output");
  const desktop = join(project, "electron");
  const stagingRoot = join(temporary, "electron-staging");
  const userDataRoot = join(temporary, "electron-user-data");
  await mkdir(project);
  await mkdir(desktop);
  await mkdir(stagingRoot);
  await mkdir(userDataRoot);
  for (const name of ["main.ts", "preload.cts", "renderer.ts", "contracts.ts"]) {
    await copyFile(join(fixtures, "electron", name), join(desktop, name));
  }
  await copyFile(join(fixtures, "remote-consumer.ts"), join(project, "remote-consumer.ts"));

  // The scriptless dev package contributes its official declarations only.
  // Runtime executable selection is independently pinned and checked above.
  const typesRoot = join(repository, "node_modules", "electron");
  const declarationMetadata = await readFile(join(typesRoot, "package.json"));
  const packageMetadata: unknown = JSON.parse(declarationMetadata.toString("utf8"));
  assert.ok(record(packageMetadata) && packageMetadata.version === electronRelease.version);
  const declarationBytes = await readFile(join(typesRoot, "electron.d.ts"));
  const declarationsRoot = join(project, "electron-declarations");
  await mkdir(declarationsRoot);
  // Preserve Electron's original declaration package scope: its export assignments
  // are CommonJS declarations even when the consuming main uses native Node ESM.
  await writeFile(join(declarationsRoot, "package.json"), declarationMetadata);
  await writeFile(join(declarationsRoot, "electron.d.ts"), declarationBytes);

  // The original packed campaign deliberately mutates its OCI executable blob.
  // Give this independently evaluated Desktop payload distinct immutable bytes.
  const good = await registry.publish("electron-host", source + "\n// Independent Electron main qualification payload.\n");
  const inputs = { tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, good };
  await writeFile(join(project, "bootstrap.ts"),
    'import { runElectronQualification } from "./electron/main.js";\n' +
    'import type { PublicationInputs } from "./remote-consumer.js";\nconst inputs = ' +
    JSON.stringify(inputs, null, 2) + " satisfies PublicationInputs;\n" +
    "runElectronQualification(inputs, " + JSON.stringify(userDataRoot) + ");\n");

  const strict = {
    target: "ES2024", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
    skipLibCheck: false, noEmitOnError: true, rootDir: ".", outDir: "output",
  };
  await writeFile(join(project, "tsconfig.node.json"), JSON.stringify({
    compilerOptions: { ...strict, module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024", "DOM"], types: ["node"] },
    files: ["electron/main.ts", "electron/preload.cts", "electron/contracts.ts", "remote-consumer.ts", "bootstrap.ts", "electron-declarations/electron.d.ts"],
  }, null, 2));
  await writeFile(join(project, "tsconfig.renderer.json"), JSON.stringify({
    compilerOptions: { ...strict, module: "ESNext", moduleResolution: "Bundler", lib: ["ES2024", "DOM"], types: [] },
    files: ["electron/renderer.ts", "electron/contracts.ts"],
  }, null, 2));
  const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
  const compile = async (configuration: string) => {
    const result = await runFile(execPath, [compiler, "--project", configuration, "--listFiles", "--pretty", "false"],
      { cwd: project, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
    return result.stdout.trim().split(/\r?\n/u);
  };
  const nodeFiles = await compile("tsconfig.node.json");
  assert.ok(nodeFiles.some(file => file.startsWith(join(directory, "node_modules") + sep) &&
    file.includes("@extension-foundation") && file.endsWith("index.d.ts")), "Use the installed public package declarations");
  assert.ok(nodeFiles.includes(join(declarationsRoot, "electron.d.ts")));
  assert.ok(nodeFiles.every(file => !file.startsWith(join(repository, "packages") + sep)), "No producer package source or output alias");
  const rendererFiles = await compile("tsconfig.renderer.json");
  assert.ok(rendererFiles.every(file => !file.includes(sep + "@types" + sep + "node" + sep) && !file.endsWith("electron.d.ts")),
    "The DOM renderer must compile independently of Node and Electron ambient APIs");
  await copyFile(join(fixtures, "electron", "index.html"), join(output, "electron", "index.html"));
  const preload = await readFile(join(output, "electron", "preload.cjs"), "utf8");
  assert.deepEqual([...preload.matchAll(/\brequire\("([^"]+)"\)/gu)].map(match => match[1]), ["electron"],
    "Sandboxed preload can require only the Electron bridge, with all local contract imports erased");

  const running = runNativeFile(executable, [join(output, "bootstrap.js")],
    { cwd: project, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
  const childPid = running.child.pid;
  const execution = await running;
  assert.ok(childPid !== undefined && childPid > 0);
  const marker = "EF_ELECTRON_RESULT ";
  const markers = execution.stdout.split(/\r?\n/u).filter(line => line.startsWith(marker));
  assert.equal(markers.length, 1, "A complete Desktop journey must emit one final result");
  const observed: unknown = JSON.parse(markers[0]!.slice(marker.length));
  assert.ok(record(observed) && record(observed.versions) && record(observed.facts));
  assert.equal(observed.pid, childPid);
  assert.equal(observed.versions.electron, electronRelease.version);
  assert.equal(observed.versions.node, electronRelease.node);
  assert.deepEqual(observed.result, { ok: true, value: { title: "Desktop Review", slug: "desktop-review" } });
  assert.deepEqual(observed.visibleState, {
    visibleResult: "Published Desktop Review as desktop-review", buttonLabel: "Publish",
    bridgeKeys: ["environment", "publish"], hasNodeRequire: false, hasNodeProcess: false,
    environment: { sandboxed: true, contextIsolated: true, processType: "renderer", electron: electronRelease.version, node: electronRelease.node },
  });
  assert.deepEqual(observed.refusals, { sender: 1, argument: 1, "authority-before": 1, "authority-after": 1 });
  assert.deepEqual(observed.witness, { evaluations: 1, effects: 1 });
  assert.equal(observed.receiverAuthorityCalls, 2);
  assert.equal(observed.closedWindows, 2);
  assert.equal(observed.facts.digest, good.digest);
  assert.equal(observed.facts.publisherKeyDigest, good.trustedPublisher.keyDigest);
  assert.equal(observed.facts.signatureProfile, "cosign-direct-key");
  assert.equal(observed.facts.executableProfile, "self-contained-esm-v1");
  assert.equal(observed.facts.scope, "example/publishing");
  assert.ok(typeof observed.resolved === "string");
  const entry = await realpath(fileURLToPath(observed.resolved));
  assert.ok(entry.startsWith(join(await realpath(directory), "node_modules") + sep));
  assert.ok(Array.isArray(observed.rendererProcessIds) && observed.rendererProcessIds.length >= 1);
  const pids = [childPid];
  for (const pid of observed.rendererProcessIds) {
    assert.ok(typeof pid === "number" && Number.isInteger(pid) && pid > 0 && pid !== childPid);
    pids.push(pid);
  }
  for (const pid of new Set(pids)) await assertTerminated(pid);
  assert.deepEqual(await readdir(stagingRoot), []);
  return {
    release: electronRelease, executableDigest, declarationsDigest: sha256(declarationBytes),
    declarationPackageDigest: sha256(declarationMetadata),
    nodeCompilerInputs: nodeFiles.length, rendererCompilerInputs: rendererFiles.length,
    actualProcessExitVerified: true, emptyStagingVerified: true, observed,
  };
}
