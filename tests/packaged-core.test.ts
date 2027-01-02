import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { access, copyFile, mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { qualifiedArchiveName } from "../architecture/checks/plugin-qualification/qualification-profile.ts";
import { assertCorePeer, publishedPackArguments } from "../architecture/checks/plugin-qualification/core-peer.ts";
import { parse as parseYaml } from "yaml";
import { runFile as runFiniteFile } from "./qualification/artifact/native-tools.ts";

const runFile = promisify(execFile);
const repository = fileURLToPath(new URL("../", import.meta.url));
const fixtures = join(repository, "tests", "fixtures", "packaged-core");
const compiler = join(repository, "node_modules", "typescript", "bin", "tsc");
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

async function pnpm(args: readonly string[], cwd: string): Promise<void> {
  const executable = process.env["npm_execpath"];
  assert.ok(executable && isAbsolute(executable), "Run this test through the repository's pinned pnpm");
  await runFile(process.execPath, [executable, ...args], { cwd, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
}

/** A source text and not a fixture file: the repository itself does not depend on React at its root. */
const reactConsumer = [
  "import { canonicalJson } from \"@extension-foundation/core\";",
  "import { Action, ComponentsProvider, Stack, Text } from \"@extension-foundation/core/ui/react\";",
  "import { createElement } from \"react\";",
  "import { renderToStaticMarkup } from \"react-dom/server\";",
  "",
  "// @ts-expect-error an action needs onPress or run",
  "export const refused = createElement(Action, { label: \"x\" });",
  "",
  "export function observe(): unknown {",
  "  return { root: typeof canonicalJson, markup: renderToStaticMarkup(createElement(ComponentsProvider, { resolve: (kind: string) => kind as \"div\" },",
  "    createElement(Stack, null, createElement(Text, null, \"a\")))) };",
  "}",
].join("\n");

/** The `name@version` entries of a pnpm lockfile with their integrity. */
async function lockedBytes(lockfile: string): Promise<Map<string, unknown>> {
  const lock: unknown = parseYaml(await readFile(lockfile, "utf8"));
  assert.ok(object(lock) && object(lock["packages"]));
  return new Map(Object.entries(lock["packages"]).map(([key, entry]) => {
    assert.ok(object(entry) && object(entry["resolution"]));
    return [key, entry["resolution"]["integrity"]];
  }));
}

/** The one version of each package that the reviewed lockfile of this repository holds. */
async function reviewedVersions(names: readonly string[]): Promise<Record<string, string>> {
  const keys = [...(await lockedBytes(join(repository, "pnpm-lock.yaml"))).keys()];
  return Object.fromEntries(names.map(name => {
    const versions = keys.filter(key => key.startsWith(`${name}@`)).map(key => key.slice(name.length + 1));
    assert.equal(versions.length, 1, `one reviewed version of ${name}`);
    return [name, versions[0]!] as const;
  }));
}

/**
 * A clean machine has the reviewed archives in its store but no registry metadata. This fetches the metadata once,
 * pins the whole closure to reviewed versions and refuses any other bytes, so the install can then run offline.
 */
async function admit(directory: string, pinned: readonly string[]): Promise<void> {
  const overrides = Object.entries(await reviewedVersions(pinned));
  await writeFile(join(directory, "pnpm-workspace.yaml"),
    ["overrides:", ...overrides.map(([name, version]) => `  "${name}": "${version}"`), ""].join("\n"));
  await pnpm(["install", "--lockfile-only", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  const reviewed = await lockedBytes(join(repository, "pnpm-lock.yaml"));
  for (const [key, integrity] of await lockedBytes(join(directory, "pnpm-lock.yaml"))) {
    if (!key.includes("@file:")) assert.equal(integrity, reviewed.get(key), `unreviewed registry bytes: ${key}`);
  }
}

async function consumer(directory: string, archive: string, fixture: string, ownerFiles: readonly string[] = [],
  extra: Readonly<Record<string, string>> = {}, source?: string) {
  await mkdir(directory);
  await writeFile(join(directory, "package.json"), JSON.stringify({
    name: "external-core-consumer", private: true, type: "module",
    dependencies: { "@extension-foundation/core": `file:${archive}`, ...extra },
  }, null, 2));
  if (source === undefined) await copyFile(join(fixtures, fixture), join(directory, "consumer.ts"));
  else await writeFile(join(directory, "consumer.ts"), source);
  await copyFile(join(fixtures, "types.ts"), join(directory, "types.ts"));
  for (const file of ownerFiles) await copyFile(join(fixtures, file), join(directory, file));
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", types: [],
      // A React program has the page types; every other consumer of core is checked without them.
      lib: Object.keys(extra).length > 0 ? ["ES2024", "DOM"] : ["ES2024"],
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
      skipLibCheck: false, noEmitOnError: true, declaration: true, outDir: "output",
    }, files: ["consumer.ts", "types.ts", ...ownerFiles],
  }, null, 2));
  if (Object.keys(extra).length > 0) await admit(directory, [...Object.keys(extra), "csstype", "scheduler"]);
  else await pnpm(["install", "--lockfile-only", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  await pnpm(["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  const compile = await runFile(process.execPath, [compiler, "--project", "tsconfig.json", "--listFiles", "--pretty", "false"], {
    cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024,
  });
  const inputs = compile.stdout.trim().split(/\r?\n/u);
  assert.ok(inputs.some(path => path.includes("@extension-foundation") && path.endsWith("index.d.ts")),
    "the real installed declarations must be compiler inputs");
  assert.ok(inputs.every(path => !path.includes(`${sep}packages${sep}core${sep}src${sep}`)),
    "the consumer must not compile provider checkout source");
  const execution = await runFile(process.execPath, ["--input-type=module", "-e",
    'import { observe } from "./output/consumer.js"; console.log(JSON.stringify({ result: observe(), resolved: import.meta.resolve("@extension-foundation/core") }));'], {
    cwd: directory, timeout: 30_000, maxBuffer: 1024 * 1024,
  });
  const observed: unknown = JSON.parse(execution.stdout);
  assert.ok(object(observed) && typeof observed["resolved"] === "string");
  const entry = await realpath(fileURLToPath(observed["resolved"]));
  assert.ok(entry.startsWith(join(await realpath(directory), "node_modules") + sep), `public root must resolve inside the isolated installation: ${entry} (consumer ${directory})`);
  const packageRoot = dirname(dirname(entry));
  const inventory = (await readdir(join(packageRoot, "dist"), { recursive: true, withFileTypes: true }))
    .filter(item => item.isFile()).map(item => relative(join(packageRoot, "dist"), join(item.parentPath, item.name)).split(sep).join("/"));
  assert.deepEqual(inventory.sort(), ["index", "features/contributions/index", "features/contributions/contracts",
    "features/contributions/inert-metadata", "features/contributions/create-point-contribution",
    "features/contributions/identity", "features/contributions/point-contracts",
    "features/contributions/match-point-contributions",
    ...["index", "capabilities", "context", "contributions", "descriptors", "events", "http", "operations", "places", "plugin",
      "settings", "state", "theme", "view-state"].map(name => `features/contract/${name}`),
    "run", "features/errors/index", ...["index", "context", "may-call", "run-logic", "signal", "view-context"].map(name => `features/run/${name}`),
    ...["index", "canonical-json", "collection-output", "collection-target", "compare-schemas", "compatibility", "data-plan", "export-name", "ids", "limit-covers", "limits", "older-value", "public-settings", "read-manifest", "schema", "schema-words", "types"].map(name => `features/manifest/${name}`),
    ...["index", "definitions", "describe-capability", "describe-plugin", "problems", "requires", "schemas"].map(name => `features/describe/${name}`),
    "ui", "ui-react",
    ...["index", "components", "properties", "typed-edit", "unfold", "view-host"].map(name => `features/ui/${name}`),
    ...["index", "components", "hooks"].map(name => `features/ui-react/${name}`),
    ...["index", "contents", "digest", "entry-gate", "format", "limits", "types"].map(name => `features/package/${name}`)]
    .flatMap(name => [`${name}.js`, `${name}.d.ts`, `${name}.d.ts.map`]).sort());
  await assert.rejects(runFile(process.execPath, ["--input-type=module", "-e",
    'await import("@extension-foundation/core/dist/features/contributions/match-contributions.js");'], {
    cwd: directory, timeout: 30_000, maxBuffer: 1024 * 1024,
  }), (error: unknown) => error instanceof Error && "stderr" in error &&
    typeof error.stderr === "string" && error.stderr.includes("ERR_PACKAGE_PATH_NOT_EXPORTED"));
  await assert.rejects(runFile(process.execPath, ["--input-type=module", "-e",
    'import { matchContributions } from "@extension-foundation/core";'], {
    cwd: directory, timeout: 30_000, maxBuffer: 1024 * 1024,
  }), (error: unknown) => error instanceof Error && "stderr" in error &&
    typeof error.stderr === "string" && error.stderr.includes("does not provide an export named 'matchContributions'"));
  return observed["result"];
}

/** Exercise the installed author API across bounded groups, not an all-project runtime admission. */
function bindingScaleSource(count: number, batchSize: number): string {
  const lines = ['import { contributionsForBinding, matchPointContributions, type OwnerExtensionPoint } from "@extension-foundation/core";'];
  const operations = ["add", "observe", "decorate", "replace"] as const;
  for (let start = 0; start < count; start += batchSize) {
    const indexes = Array.from({ length: Math.min(batchSize, count - start) }, (_, index) => start + index);
    lines.push(`export function checkGroup${start}(input: unknown) {`);
    for (const index of indexes) {
      lines.push(`  const point${index} = { id: "scale/point-${index}", revision: 1, contracts: [{`,
        `    id: "scale/settings-${index}", revision: 1, operation: "${operations.at(index % operations.length)}",`,
        `    validate: (value: unknown): value is { value_${index}: number } =>`,
        `      typeof value === "object" && value !== null && "value_${index}" in value && typeof value.value_${index} === "number",`,
        `  }] } as const satisfies OwnerExtensionPoint<unknown>;`);
    }
    lines.push(`  const result = matchPointContributions(input, [${indexes.map(index => `point${index}`).join(", ")}]);`,
      "  if (!result.ok) return;");
    for (const index of indexes) {
      lines.push(`  const payload${index} = contributionsForBinding(result.selected, point${index}, point${index}.contracts[0])[0]!.payload;`,
        `  const value${index}: number = payload${index}.value_${index};`,
        "  // @ts-expect-error another owner cannot supply this payload",
        `  payload${index}.value_${(index + 1) % count};`,
        `  void value${index};`);
    }
    lines.push("}");
  }
  return lines.join("\n") + "\n";
}

/** GNU timeout owns the measured process group; the shared executor bounds the outer call. */
function runTimedCompiler(directory: string, args: readonly string[], seconds = 60) {
  return runFiniteFile("/usr/bin/timeout", ["--verbose", "--signal=KILL", `${seconds}s`,
    "/usr/bin/time", "-f", "EF_SCALE_PEAK_RSS_KIB=%M", process.execPath, ...args], {
    cwd: directory, timeout: (seconds + 5) * 1_000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, LC_ALL: "C" },
  });
}

async function processTerminated(pid: number): Promise<boolean> {
  try {
    const stat = await readFile(`/proc/${pid}/stat`, "utf8");
    // A zombie has exited; reaping an orphan is the operating system's responsibility.
    const state = stat.slice(stat.lastIndexOf(")") + 2).charAt(0);
    return state === "Z" || state === "X";
  } catch (error) {
    if (object(error) && error["code"] === "ENOENT") return true;
    throw error;
  }
}

async function qualifyCompilerDeadline(directory: string): Promise<void> {
  const pidsPath = join(directory, "deadline-pids.json");
  const preload = join(directory, "hold-compiler.mjs");
  // Instrument the actual installed compiler invocation before its CLI starts.
  // Both the held shim and its controlled descendant have a finite fallback lifetime.
  await writeFile(preload, [
    'import { spawn } from "node:child_process";',
    'import { writeFileSync } from "node:fs";',
    'const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 15000)"], { stdio: "ignore" });',
    `writeFileSync(${JSON.stringify(pidsPath)}, JSON.stringify([process.pid, child.pid]));`,
    'await new Promise(resolve => setTimeout(resolve, 15000));',
  ].join("\n"));
  await assert.rejects(runTimedCompiler(directory, ["--import", preload, compiler, "--version"], 5),
    (error: unknown) => object(error) && error["signal"] === "SIGKILL" &&
      typeof error["stderr"] === "string" && error["stderr"].includes("sending signal KILL"));
  const pids: unknown = JSON.parse(await readFile(pidsPath, "utf8"));
  assert.ok(Array.isArray(pids) && pids.length === 2 && pids.every(pid => Number.isSafeInteger(pid) && pid > 0));
  for (const pid of pids) {
    const deadline = performance.now() + 1_000;
    while (!await processTerminated(pid) && performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.ok(await processTerminated(pid), "Timed compiler shim and descendant must both stop");
  }
}

async function qualifyBindingScale(directory: string) {
  await writeFile(join(directory, "tsconfig.scale.json"), JSON.stringify({
    extends: "./tsconfig.json", compilerOptions: { noEmit: true, declaration: false }, files: ["scale.ts"],
  }));
  // GNU measurement and group timeout are optional together; other platforms still compile.
  const timed = process.platform === "linux" && await Promise.all(
    ["/usr/bin/time", "/usr/bin/timeout"].map(path => access(path, constants.X_OK)),
  ).then(() => true, () => false);
  if (timed) await qualifyCompilerDeadline(directory);
  const measurements = [];
  for (const [count, batchSize] of [[10, 16], [64, 64], [100, 16], [1_000, 16]] as const) {
    await writeFile(join(directory, "scale.ts"), bindingScaleSource(count, batchSize));
    const samples = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const args = [compiler, "--project", "tsconfig.scale.json", "--listFiles", "--pretty", "false"];
      const start = performance.now();
      const execution = timed ? await runTimedCompiler(directory, args)
        : await runFiniteFile(process.execPath, args, { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
      const durationMs = Math.round(performance.now() - start);
      const inputs = execution.stdout.trim().split(/\r?\n/u);
      assert.ok(inputs.some(path => path.includes("@extension-foundation") && path.endsWith("index.d.ts")));
      assert.ok(inputs.every(path => !path.includes(`${sep}packages${sep}core${sep}src${sep}`)));
      const peak = /EF_SCALE_PEAK_RSS_KIB=(\d+)/u.exec(execution.stderr)?.at(1);
      assert.ok(!timed || peak !== undefined, "GNU time must report the compiler process peak RSS");
      samples.push({ durationMs, peakRssKiB: peak === undefined ? null : Number(peak) });
    }
    measurements.push({ count, batchSize, negativeChecks: count, samples });
  }
  return { measurements, deadlineProbe: timed ? "passed" : "not-applicable" };
}

/** Published 0.1.0 is an immutable schema-2 reader, kept independent of checkout source. */
async function qualifyWireParity(directory: string, currentArchive: string): Promise<void> {
  await mkdir(directory);
  const published = join(fixtures, "core-0.1.0.tgz");
  assert.equal(createHash("sha256").update(await readFile(published)).digest("hex"),
    "de82b924a1ef6fb5909023d556adc1d10c79132c3744b801a38e7a4c7f5be815");
  await writeFile(join(directory, "package.json"), JSON.stringify({ private: true, type: "module", dependencies: {
    "old-core": `file:${published}`, "new-core": `file:${currentArchive}`,
  } }));
  await pnpm(["install", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  await writeFile(join(directory, "probe.mjs"), `
import assert from "node:assert/strict";
import * as old from "old-core";
import * as current from "new-core";
const point = { id: "wire/point", revision: 1, contracts: [{ id: "wire/settings", revision: 3,
  operation: "add", validate: value => value !== null && typeof value === "object" &&
    Object.keys(value).join() === "text" && typeof value.text === "string" }] };
// Literal historical schema-2 bytes: never regenerate this fixture through current author code.
const historical = '[{"schemaVersion":2,"id":"plugin/historical","extensionPoint":{"id":"wire/point","revision":1},"contract":{"id":"wire/settings","revision":3},"operation":"add","required":true,"payload":{"text":"published"}}]';
const authored = JSON.stringify([current.createPointContribution(point, point.contracts[0], {
  id: "plugin/current", payload: { text: "new author" },
})]);
for (const encoded of [historical, authored]) {
  const previous = old.matchPointContributions(JSON.parse(encoded), [point]);
  const next = current.matchPointContributions(JSON.parse(encoded), [point]);
  assert.equal(previous.ok, true);
  assert.deepEqual(next, previous);
  const invalid = JSON.parse(encoded);
  invalid[0].payload.text = 42;
  assert.deepEqual(current.matchPointContributions(invalid, [point]), old.matchPointContributions(invalid, [point]));
}
console.log("schema-2-bidirectional-parity");
`);
  const output = await runFile(process.execPath, ["probe.mjs"], { cwd: directory, timeout: 30_000 });
  assert.equal(output.stdout.trim(), "schema-2-bidirectional-parity");
}

test("the only allowed peer of core is an optional React", () => {
  const range = ">=19.0.0 <20";
  const peers = { peerDependencies: { react: range }, peerDependenciesMeta: { react: { optional: true } } };
  assertCorePeer(peers);
  for (const refused of [
    { ...peers, peerDependencies: { react: "19.3.1" } },
    { ...peers, peerDependencies: { react: "^19.3.1" } },
    { ...peers, peerDependencies: { react: range, "react-dom": range } },
    { ...peers, peerDependencies: { vue: "3.0.0" } },
    { ...peers, peerDependenciesMeta: { react: { optional: false } } },
    { peerDependencies: peers.peerDependencies },
    { ...peers, optionalDependencies: { react: range } },
  ]) assert.throws(() => assertCorePeer(refused), assert.AssertionError);
});

test("one exact core archive supports independent strict installed consumers and closed package exports", { timeout: 180_000 }, async context => {
  const metadata: unknown = JSON.parse(await readFile(join(repository, "node_modules", "typescript", "package.json"), "utf8"));
  assert.ok(object(metadata) && typeof metadata["version"] === "string");
  const compilerVersion = metadata["version"].split(".").map(Number);
  assert.ok((compilerVersion[0] ?? 0) > 7 || compilerVersion[0] === 7 &&
    ((compilerVersion[1] ?? 0) > 0 || (compilerVersion[2] ?? 0) >= 2), "TypeScript 7.0.2+ is required");
  const temporary = await mkdtemp(join(tmpdir(), "extension-core-consumers-"));
  context.after(() => rm(temporary, { recursive: true, force: true }));
  await pnpm(["--dir", "packages/core", "build"], repository);
  const archives = join(temporary, "archives");
  await mkdir(archives);
  const supplied = process.env["EF_CORE_INPUT_ARCHIVE"];
  if (supplied === undefined) await pnpm(["--dir", "packages/core", "pack", "--pack-destination", archives,
    ...publishedPackArguments], repository);
  else {
    assert.ok(isAbsolute(supplied), "The supplied core archive must have an absolute path");
    await copyFile(supplied, join(archives, qualifiedArchiveName("packages/core")), constants.COPYFILE_EXCL);
  }
  const names = (await readdir(archives)).filter(name => name.endsWith(".tgz"));
  assert.equal(names.length, 1);
  const archive = join(archives, names[0]!);
  const digest = createHash("sha256").update(await readFile(archive)).digest("hex");
  await qualifyWireParity(join(temporary, "wire-parity"), archive);
  const heading = await consumer(join(temporary, "heading"), archive, "headline-consumer.ts");
  const quota = await consumer(join(temporary, "quota"), archive, "quota-consumer.ts");
  const points = await consumer(join(temporary, "points"), archive, "point-consumer.ts",
    ["point-label-owner.ts", "point-limit-owner.ts"]);
  const revisions = await consumer(join(temporary, "revisions"), archive, "revision-consumer.ts");
  const receivers = await consumer(join(temporary, "receivers"), archive, "receiver-consumer.ts");
  assert.deepEqual(heading, {
    rendered: ["Title: EARLY WORK"],
    omitted: [{ id: "future/panel", extensionPoint: { id: "presentation/panels", revision: 1 },
      contract: { id: "presentation/panel", revision: 1 }, operation: "add", reason: "unknown-point" }],
    requiredFailure: "unknown-required-point", malformedFailure: "invalid-contribution-payload",
    validatorFailure: "invalid-owner-validator", evaluatedOnRefusal: 0, retainedText: "early work", mutationRefused: true,
  });
  assert.deepEqual(quota, {
    outcome: { allowed: true, free: 5 }, incompatible: "unsupported-required-revision",
    optional: [{ id: "account/review-budget", extensionPoint: { id: "scheduler/admission", revision: 1 },
      contract: { id: "scheduler/quota", revision: 6 }, operation: "add", reason: "unsupported-revision" }],
    effectsOnRefusal: 0, queues: ["review", "export"], frozenQueues: true,
  });
  assert.deepEqual(points, {
    snapshotFrozen: true, snapshotDetached: true,
    diagnostics: ["plugin/invalid-first", "plugin/invalid-second"].map(id => ({
      id, extensionPoint: { id: "document/review", revision: 1 },
      contract: { id: "document/output-limit", revision: 1 }, operation: "add",
    })),
    malformedAttributed: false,
    operations: ["add", "observe", "decorate", "replace"],
    values: [80, "observe", "decorate", "replace"], frozen: true,
    swappedOptional: "unsupported-operation-contract", rejectedBeforePredicates: true,
    unsupportedRequired: "unsupported-required-point-revision", omittedUnknownPoint: ["unknown-point"],
    independentOwnerValues: ["EXTERNAL", 6],
    projection: { limit: 80, label: "observe", absent: 0, validatorCalls: 0, frozen: true, sameRow: true },
  });
  assert.deepEqual(revisions, {
    oldBeforeUpgrade: 4, oldAndNewAfterUpgrade: [4, 3], newPointRevision: 3,
    incompatible: "unsupported-required-revision", unsupportedPoint: "unsupported-required-point-revision",
    preflightCallsOnRefusal: 0, noSelectedPrefix: true,
    projected: [4, 3, 3], crossPoint: 0, projectionValidationCalls: 0,
  });
  assert.deepEqual(receivers, {
    accepted: [4, 2, 1], receivers: [true, true],
    refusals: Array.from({ length: 3 }, () => "invalid-contribution-payload"), boundCalls: 2,
  });
  assert.deepEqual(await consumer(join(temporary, "ui"), archive, "ui-consumer.ts"),
    { root: "function", kinds: 13, image: { kind: "text", props: { children: "Picture" } } });
  assert.ok((await readdir(join(temporary, "ui", "node_modules", ".pnpm"))).every(name => !name.startsWith("react@")),
    "core and core/ui must work in a project without React");
  assertCorePeer(JSON.parse(await readFile(join(temporary, "ui", "node_modules", "@extension-foundation", "core", "package.json"), "utf8")));
  assert.deepEqual(await consumer(join(temporary, "ui-react"), archive, "", [],
    await reviewedVersions(["react", "react-dom", "@types/react", "@types/react-dom"]), reactConsumer),
    { root: "function", markup: "<stack><text>a</text></stack>" });
  const bindingScale = await qualifyBindingScale(join(temporary, "points"));
  context.diagnostic(JSON.stringify({ profile: "installed-binding-type-scale", compiler: metadata["version"],
    archiveSha256: digest, freshCompilerProcesses: true, ...bindingScale }));
  const retainedDirectory = process.env["EF_QUALIFICATION_ARTIFACT_DIR"];
  if (retainedDirectory !== undefined) {
    assert.ok(isAbsolute(retainedDirectory), "Qualification artifact directory must be absolute");
    await mkdir(retainedDirectory, { recursive: true });
    await copyFile(archive, join(retainedDirectory, qualifiedArchiveName("packages/core")), constants.COPYFILE_EXCL);
  }
  context.diagnostic(`core archive sha256:${digest}; TypeScript ${metadata["version"]}; seven distinct installed consumers passed`);
});
