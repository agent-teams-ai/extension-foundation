import { readFile } from "node:fs/promises";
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
const PENDING = [
  { rule: "module and root tests with smoke and isolate", until: "release of @get-modular/effect/testing" },
  { rule: "checkWiring", until: "composition root" },
];
const COMMAND = "node architecture/checks/host-consumer-profile.ts && node --test tests/host-consumer-profile.test.ts";

export interface HostProfileInput {
  readonly profile: unknown;
  readonly titleProfile: unknown;
  readonly workspace: unknown;
  readonly manifest: unknown;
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
  requireCondition(isDeepStrictEqual(profile, {
    schemaVersion: 1,
    owner: "architecture",
    standard: profile.standard,
    scope: ["packages/host"],
    cohort,
    roots: ROOTS,
    enforcement: "architecture:host-profile",
    pending: PENDING,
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
export async function checkHostModules(root: string): Promise<void> {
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
}

export async function readHostProfileInput(root: string): Promise<HostProfileInput> {
  const read = (path: string) => readFile(join(root, path), "utf8");
  return {
    profile: parseStrictJson(await read(HOST_PROFILE_PATH)),
    titleProfile: parseStrictJson(await read(TITLE_PROFILE_PATH)),
    workspace: parseYaml(await read("pnpm-workspace.yaml")),
    manifest: parseStrictJson(await read("package.json")),
  };
}

export async function checkHostConsumerProfile(root: string): Promise<void> {
  validateHostConsumerProfile(await readHostProfileInput(root));
  await checkHostModules(root);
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
