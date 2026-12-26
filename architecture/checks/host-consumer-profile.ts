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
// The Host root and the inner root of one plugin instance.
const ROOTS = [`${HOST_SOURCE}/composition/host.root.ts`, `${HOST_SOURCE}/composition/plugin-instance.root.ts`];
const STANDARD = {
  "repository": "agent-teams-ai/get-modular",
  "revision": "053f0577e363ffce7dfd0375d5aefe8824ab6ec5",
  "path": "docs/architecture/common-assembly.md",
  "anchor": "consumer-module-standard",
  "sha256": "10ab5f59997da8163b24fdab534d73782ef3bfe0af6365f110f99ad1b8a2de4c"
};
const EVIDENCE = {
  "path": "docs/research/evidence/cms-review-20261226.tar.gz",
  "sha256": "befa52bd076dce3a5aba3c2700a965213c55898ca7dcbf150147c368813cef14"
};
const FEATURES = ["access", "actions", "calls", "capabilities", "commands", "diagnostics", "grants", "guarded-states", "history", "installations", "names", "network", "packages", "permission-summary", "plugin-instance", "questions", "relation-graph", "rights", "running", "settings"];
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
const PENDING = [
  { rule: "module and root tests with smoke and isolate", until: "release of @get-modular/effect/testing" },
];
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
    status: "pending",
    evidence: EVIDENCE,
    features: FEATURES,
    declarations: DECLARATIONS,
  }), "profile differs from the reviewed adoption or from the Get Modular catalog versions");
  requireCondition(scripts["architecture:host-profile"] === COMMAND, "the enforcement command differs");
  for (const gate of ["architecture:check", "architecture:check:fast"]) {
    const script = scripts[gate];
    requireCondition(typeof script === "string" && script.split("&&").map(part => part.trim()).includes("pnpm architecture:host-profile"),
      `${gate} must run the host profile`);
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
export async function checkHostModules(root: string): Promise<readonly string[]> {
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
  return graph.files;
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
  await Promise.all(ROOTS.map(path => readFile(join(root, path), "utf8")));
  validateHostCompositionInventory(await checkHostModules(root));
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
