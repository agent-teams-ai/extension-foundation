import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { observeSourceGraph } from "@agent-teams/engineering-foundation/source-graph";
import { checkModuleLayout, checkNamespaces } from "@get-modular/conformance";
import { parse as parseYaml } from "yaml";

import { parseStrictJson } from "./strict-json.mjs";

export const HOST_PROFILE_PATH = "architecture/host-consumer-profile.json";
const TITLE_PROFILE_PATH = "architecture/title-test-consumer-profile.json";
const NAMESPACE = "extension-foundation/host";
const HOST_SOURCE = "packages/host/src";
// Native Host and plugin-instance roots; S8 adds only contract surfaces.
const ROOTS = [
  "packages/host/src/composition/host.root.ts",
  "packages/host/src/composition/plugin-instance.root.ts"
];
const STANDARD = {
  "repository": "agent-teams-ai/get-modular",
  "revision": "a89136533ee2fbb3072dcb116efcf25f920ebe2e",
  "path": "docs/architecture/common-assembly.md",
  "anchor": "consumer-module-standard",
  "sha256": "2fd49347b46b6b32c57cf3c04021c66116bbfd21311ef7491e38601918920317"
};
const EVIDENCE = {
  "path": "docs/research/evidence/cms-review-a891365.tar.gz",
  "sha256": "4a12fc41ae19a7321cf092d256696c4068634a24b82143d51414febdf4532880"
};
const FEATURES = ["access", "actions", "calls", "capabilities", "commands", "connections", "diagnostics", "grants", "guarded-states", "history", "installations", "names", "network", "packages", "permission-summary", "plugin-instance", "questions", "relation-graph", "rights", "running", "settings"];
const OUTER_ADAPTERS = [
  {
    "entrypoint": "packages/host/src/trial/index.ts",
    "classification": "disposable-fixture",
    "compositionRoot": "packages/host/src/composition/host.root.ts",
    "permissions": "simulated-session-or-ask",
    "network": "plan-only",
    "clock": "effect-test-clock"
  }
];
const DECLARATIONS = [
  "packages/host/src/composition/host-inputs.declaration.ts",
  "packages/host/src/composition/instance-factory.declaration.ts",
  "packages/host/src/features/access/composition/access.declaration.ts",
  "packages/host/src/features/actions/composition/actions.declaration.ts",
  "packages/host/src/features/calls/composition/calls.declaration.ts",
  "packages/host/src/features/capabilities/composition/capabilities.declaration.ts",
  "packages/host/src/features/commands/composition/commands.declaration.ts",
  "packages/host/src/features/diagnostics/composition/diagnostics.declaration.ts",
  "packages/host/src/features/grants/composition/grants.declaration.ts",
  "packages/host/src/features/guarded-states/composition/guarded-states.declaration.ts",
  "packages/host/src/features/history/composition/history.declaration.ts",
  "packages/host/src/features/installations/composition/installations.declaration.ts",
  "packages/host/src/features/installations/composition/plugin-states.declaration.ts",
  "packages/host/src/features/names/composition/names.declaration.ts",
  "packages/host/src/features/network/composition/network.declaration.ts",
  "packages/host/src/features/packages/composition/packages.declaration.ts",
  "packages/host/src/features/permission-summary/composition/permission-summary.declaration.ts",
  "packages/host/src/features/plugin-instance/composition/plugin-instance.declaration.ts",
  "packages/host/src/features/questions/composition/questions.declaration.ts",
  "packages/host/src/features/relation-graph/composition/relation-graph.declaration.ts",
  "packages/host/src/features/running/composition/running.declaration.ts",
  "packages/host/src/features/settings/composition/settings.declaration.ts"
];
const BOUNDARIES = [
  {
    "id": "connections",
    "classification": "contracts-only",
    "execution": "none",
    "sourceRoot": "packages/host/src/features/connections",
    "sources": [
      "packages/host/src/features/connections/contracts/messages.ts"
    ],
    "typesOnly": [
      "packages/host/src/features/connections/contracts/messages.ts"
    ],
    "tests": [
      "packages/host/test/features/connections/messages.types.ts"
    ],
    "pending": "V1 authorized transport"
  },
  {
    "id": "client",
    "classification": "contracts-only",
    "execution": "none",
    "sourceRoot": "packages/host/src/client",
    "sources": [
      "packages/host/src/client/contracts.ts"
    ],
    "typesOnly": [
      "packages/host/src/client/contracts.ts"
    ],
    "tests": [],
    "pending": "V3 browser composition"
  }
];
const PENDING: readonly unknown[] = [];
const NATIVE_TESTS = [
  "packages/host/test/bindings/wiring.test.ts",
  "packages/host/test/root/host-root.test.ts",
  "packages/host/test/root/native-modules.test.ts",
  "packages/host/test/composition/instance-factory.test.ts",
  "packages/host/test/features/running/running.module.test.ts"
] as const;
const NATIVE_COMMAND = "pnpm --filter @extension-foundation/core build && pnpm --filter @extension-foundation/host build && node --test --test-concurrency=1 packages/host/test/bindings/wiring.test.ts packages/host/test/root/host-root.test.ts packages/host/test/root/native-modules.test.ts packages/host/test/composition/instance-factory.test.ts packages/host/test/features/running/running.module.test.ts";
const COMMAND = "node architecture/checks/host-consumer-profile.ts && node --test tests/host-consumer-profile.test.ts";

export interface HostProfileInput {
  readonly profile: unknown;
  readonly titleProfile: unknown;
  readonly workspace: unknown;
  readonly manifest: unknown;
  readonly evidenceSha256: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`host profile: ${message}`);
}

function object(value: unknown, name: string): Record<string, unknown> {
  requireCondition(isObject(value), `${name} must be an object`);
  return value;
}

export function validateHostConsumerProfile(input: HostProfileInput): void {
  const profile = object(input.profile, "profile");
  const catalog = object(object(input.workspace, "workspace").catalog, "catalog");
  const scripts = object(object(input.manifest, "manifest").scripts, "scripts");
  const cohort = Object.fromEntries(Object.entries(catalog).filter(([name]) => name.startsWith("@get-modular/")));
  requireCondition(isDeepStrictEqual(profile.standard, object(input.titleProfile, "title profile").standard),
    "standard differs from the Title TEST pin");
  requireCondition(isDeepStrictEqual(profile.standard, STANDARD), "standard differs from the reviewed pin");
  requireCondition(input.evidenceSha256 === EVIDENCE.sha256, "retained evidence bytes differ");
  requireCondition(isDeepStrictEqual(profile, {
    schemaVersion: 1,
    owner: "architecture",
    standard: STANDARD,
    scope: ["packages/host"],
    cohort,
    roots: ROOTS,
    enforcement: "architecture:host-profile",
    pending: PENDING,
    classification: "fixture-only",
    status: "qualified-test",
    nativeQualification: { command: "qualification:host-native:check", tests: NATIVE_TESTS },
    evidence: EVIDENCE,
    features: FEATURES,
    declarations: DECLARATIONS,
    boundaries: BOUNDARIES,
    outerAdapters: OUTER_ADAPTERS,
  }), "profile differs from the reviewed adoption or from the Get Modular catalog versions");
  requireCondition(scripts["architecture:host-profile"] === COMMAND, "the enforcement command differs");
  requireCondition(scripts["qualification:host-native:check"] === NATIVE_COMMAND, "the native qualification command differs");
  for (const gate of ["architecture:check", "architecture:check:fast"]) {
    const script = scripts[gate];
    requireCondition(typeof script === "string" && script.split("&&").map(part => part.trim()).includes("pnpm architecture:host-profile"),
      `${gate} must run the host profile`);
    requireCondition(script.split("&&").map(part => part.trim()).includes("pnpm qualification:host-native:check"),
      `${gate} must run native qualification`);
  }
}

async function declarations(root: string, files: readonly string[]): Promise<readonly unknown[]> {
  const found: unknown[] = [];
  for (const file of files.filter(path => path.endsWith(".declaration.ts"))) {
    const exported: unknown = await import(pathToFileURL(join(root, file)).href);
    found.push(...Object.values(object(exported, file)).filter(value => isObject(value) && "moduleId" in value));
  }
  return found;
}

/** Namespaces and file layout of the Consumer Module Standard, over the Foundation source graph. */
export async function checkHostModules(root: string) {
  const graph = await observeSourceGraph({ consumerRoot: root, roots: [HOST_SOURCE] });
  requireCondition(graph.parseFailures.length === 0, `unreadable sources ${graph.parseFailures.join(", ")}`);
  const useCaseExports = Object.fromEntries(graph.runtimeExports
    .filter(file => file.path.includes("/application/use-cases/"))
    .map(file => [file.path, file.exports.map(({ name, kind }) => ({ name, kind }))]));
  try {
    checkNamespaces({ namespace: NAMESPACE, declarations: await declarations(root, graph.files) as never[] });
    checkModuleLayout({
      files: graph.files,
      imports: graph.edges.map(({ from, to, mode }) => ({ from, to, mode: mode === "type-only" ? "type" : "value" })),
      useCaseExports,
    });
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error)) throw error;
    throw new Error(`host modules: ${String(error.code)}: ${JSON.stringify("details" in error ? error.details : {})}`, { cause: error });
  }
  return graph;
}

export function validateHostFeatureInventory(features: readonly string[]): void {
  requireCondition(isDeepStrictEqual([...features].sort(), FEATURES), "unknown or stale Host feature classification");
}

export function validateHostCompositionInventory(files: readonly string[]): void {
  requireCondition(isDeepStrictEqual(files.filter(path => path.endsWith(".declaration.ts")).sort(), DECLARATIONS),
    "unknown or stale Host declaration classification");
  requireCondition(isDeepStrictEqual(files.filter(path => path.endsWith(".root.ts")).sort(), [...ROOTS].sort()),
    "unknown or stale Host root classification");
}

/** Exact contracts-only paths cannot silently become an executing feature. */
export function validateHostBoundarySources(
  files: readonly string[], exports: readonly { readonly path: string; readonly status: string; readonly exports: readonly unknown[] }[],
): void {
  for (const boundary of BOUNDARIES) {
    const actual = files.filter(path => path.startsWith(`${boundary.sourceRoot}/`));
    requireCondition(boundary.sources.every(path => actual.includes(path)), `${boundary.id} is missing a classified source`);
    if (boundary.classification === "contracts-only") {
      requireCondition(isDeepStrictEqual([...actual].sort(), [...boundary.sources].sort()),
        `${boundary.id} contracts-only scope has an unknown source`);
    }
    if (boundary.classification === "adapter") {
      requireCondition(!actual.some(path => /\.(?:declaration|module|group|root)\.ts$/u.test(path)),
        `${boundary.id} adapter cannot own a composition graph`);
    }
    for (const path of boundary.typesOnly) {
      const observed = exports.find(file => file.path === path);
      requireCondition(observed?.status === "complete", `${boundary.id} type-only export facts are unavailable`);
      requireCondition(observed.exports.length === 0, `${boundary.id} type-only source exports a runtime value`);
    }
  }
}

/** Used by disposable source mutants without constructing any Host module. */
export async function checkHostBoundarySources(root: string): Promise<void> {
  const graph = await observeSourceGraph({ consumerRoot: root, roots: [HOST_SOURCE] });
  requireCondition(graph.parseFailures.length === 0, "boundary source parsing failed");
  validateHostBoundarySources(graph.files, graph.runtimeExports);
}

export async function readHostProfileInput(root: string): Promise<HostProfileInput> {
  const read = (path: string) => readFile(join(root, path), "utf8");
  return {
    profile: parseStrictJson(await read(HOST_PROFILE_PATH)),
    titleProfile: parseStrictJson(await read(TITLE_PROFILE_PATH)),
    workspace: parseYaml(await read("pnpm-workspace.yaml")),
    manifest: parseStrictJson(await read("package.json")),
    evidenceSha256: createHash("sha256").update(await readFile(join(root, EVIDENCE.path))).digest("hex"),
  };
}

export async function checkHostConsumerProfile(root: string): Promise<void> {
  validateHostConsumerProfile(await readHostProfileInput(root));
  const features = await readdir(join(root, HOST_SOURCE, "features"), { withFileTypes: true });
  validateHostFeatureInventory(features.filter(entry => entry.isDirectory()).map(entry => entry.name));
  await Promise.all([...ROOTS, ...NATIVE_TESTS, ...BOUNDARIES.flatMap(boundary => boundary.tests)].map(path => readFile(join(root, path), "utf8")));
  const graph = await checkHostModules(root);
  validateHostCompositionInventory(graph.files);
  validateHostBoundarySources(graph.files, graph.runtimeExports);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await checkHostConsumerProfile(fileURLToPath(new URL("../..", import.meta.url)));
    console.log("Consumer Module Standard host profile passed.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
