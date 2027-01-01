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
  "revision": "1f16208af765a163af63b6076f3e923ed4aae30e",
  "path": "docs/architecture/common-assembly.md",
  "anchor": "consumer-module-standard",
  "sha256": "71911b822e9de8ec3124bf53151429a84e48b39f999bcf390bbc75e898ae6f2f"
};
const EVIDENCE = {
  "path": "docs/research/evidence/cms-review-1f16208.tar.gz",
  "sha256": "31d543ab033be386ee47394d3831b8c7ab1a063cbbd10a43a046fc80d2f7c348"
};
const FEATURES = ["access", "actions", "calls", "capabilities", "commands", "connections", "diagnostics", "grants", "guarded-states", "history", "installations", "names", "network", "newer-versions", "packages", "permission-summary", "place-choices", "plugin-instance", "questions", "relation-graph", "rights", "root-lifetime", "running", "settings", "version-changes"];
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
  "packages/host/src/features/connections/composition/connections.declaration.ts",
  "packages/host/src/features/diagnostics/composition/diagnostics.declaration.ts",
  "packages/host/src/features/grants/composition/grants.declaration.ts",
  "packages/host/src/features/guarded-states/composition/guarded-states.declaration.ts",
  "packages/host/src/features/history/composition/history.declaration.ts",
  "packages/host/src/features/installations/composition/installations.declaration.ts",
  "packages/host/src/features/installations/composition/plugin-states.declaration.ts",
  "packages/host/src/features/names/composition/names.declaration.ts",
  "packages/host/src/features/network/composition/network.declaration.ts",
  "packages/host/src/features/newer-versions/composition/newer-versions.declaration.ts",
  "packages/host/src/features/packages/composition/packages.declaration.ts",
  "packages/host/src/features/permission-summary/composition/permission-summary.declaration.ts",
  "packages/host/src/features/place-choices/composition/place-choices.declaration.ts",
  "packages/host/src/features/plugin-instance/composition/plugin-instance.declaration.ts",
  "packages/host/src/features/questions/composition/questions.declaration.ts",
  "packages/host/src/features/relation-graph/composition/relation-graph.declaration.ts",
  "packages/host/src/features/root-lifetime/composition/root-lifetime.declaration.ts",
  "packages/host/src/features/running/composition/running.declaration.ts",
  "packages/host/src/features/settings/composition/settings.declaration.ts",
  "packages/host/src/features/version-changes/composition/version-changes.declaration.ts"
];
const BOUNDARIES = [
  {
    "id": "version-changes",
    "classification": "composed",
    "execution": "native-effect",
    "sourceRoot": "packages/host/src/features/version-changes",
    "sources": [
      "packages/host/src/features/version-changes/index.ts",
      "packages/host/src/features/version-changes/composition/version-changes.contracts.ts",
      "packages/host/src/features/version-changes/contracts/version-changes.ts",
      "packages/host/src/features/version-changes/composition/version-changes.declaration.ts",
      "packages/host/src/features/version-changes/composition/version-changes.module.ts",
      "packages/host/src/features/version-changes/composition/version-changes.group.ts"
    ],
    "typesOnly": [
      "packages/host/src/features/version-changes/index.ts"
    ],
    "tests": [
      "packages/host/test/features/version-changes/version-changes.module.test.ts",
      "packages/host/test/features/version-changes/migrate.test.ts",
      "packages/host/test/features/version-changes/take-back.test.ts",
      "packages/host/test/features/version-changes/affected.test.ts",
      "packages/host/test/bindings/version-changes.ts",
      "packages/host/test/root/version-changes-bindings.test.ts"
    ],
    "pending": "D2 state-set and file providers, I7 root wiring and installed migration qualification",
    "forbiddenPackages": []
  },
  {
    "id": "connections",
    "classification": "composed",
    "execution": "native-effect",
    "sourceRoot": "packages/host/src/features/connections",
    "sources": [
      "packages/host/src/features/connections/contracts/messages.ts",
      "packages/host/src/features/connections/contracts/claim.ts",
      "packages/host/src/features/connections/application/records/asset-claims.ts",
      "packages/host/src/features/connections/composition/connections.contracts.ts",
      "packages/host/src/features/connections/composition/connections.declaration.ts",
      "packages/host/src/features/connections/composition/connections.module.ts",
      "packages/host/src/features/connections/composition/connections.group.ts"
    ],
    "typesOnly": [
      "packages/host/src/features/connections/contracts/messages.ts",
      "packages/host/src/features/connections/contracts/claim.ts"
    ],
    "tests": [
      "packages/host/test/features/connections/messages.types.ts",
      "packages/host/test/features/connections/connections.module.test.ts",
      "packages/host/test/features/connections/asset-claims.test.ts",
      "packages/host/test/features/connections/claim-compatibility.test.ts",
      "packages/host/test/bindings/connections.ts",
      "packages/host/test/root/connections-root.test.ts"
    ],
    "pending": "joined connection root, invalidation and installed view qualification",
    "forbiddenPackages": []
  },
  {
    "id": "client",
    "classification": "fixed-feature",
    "execution": "resources-observation",
    "sourceRoot": "packages/host/src/client",
    "sources": [
      "packages/host/src/client/contracts.ts",
      "packages/host/src/client/composition/client.factory.ts",
      "packages/host/src/client/composition/projections.ts"
    ],
    "typesOnly": [
      "packages/host/src/client/contracts.ts"
    ],
    "tests": [
      "packages/host/test/features/client/client.test.ts",
      "packages/host/test/features/client/connection.test.ts",
      "packages/host/test/features/client/bundle.test.ts",
      "packages/host/test/features/client/lifetime.test.ts"
    ],
    "pending": "exact bundle, lifecycle, browser and installed qualification",
    "forbiddenPackages": [
      "@get-modular/assembly",
      "@get-modular/core",
      "@get-modular/effect",
      "effect"
    ]
  },
  {
    "id": "dom",
    "classification": "adapter",
    "execution": "borrowed-client",
    "sourceRoot": "packages/host/src/dom",
    "sources": [
      "packages/host/src/dom/attempt.ts",
      "packages/host/src/dom/choose-view.ts",
      "packages/host/src/dom/contracts.ts",
      "packages/host/src/dom/components.ts",
      "packages/host/src/dom/index.ts",
      "packages/host/src/dom/mount-view.ts",
      "packages/host/src/dom/styles.ts"
    ],
    "typesOnly": [],
    "tests": ["packages/host/test/features/dom/styles.test.ts"],
    "pending": "trusted installed fixture, lifecycle and three-browser qualification; no production or hostile-code isolation claim",
    "forbiddenPackages": ["@get-modular/assembly", "@get-modular/core", "@get-modular/effect", "effect"]
  },
  {
    "id": "dom-testing",
    "classification": "adapter",
    "execution": "fixture-only",
    "sourceRoot": "packages/host/src/dom/testing",
    "sources": [
      "packages/host/src/dom/testing/index.ts",
      "packages/host/src/dom/testing/data-only-child.ts",
      "packages/host/src/dom/testing/fixtures.ts",
      "packages/host/src/dom/testing/flags.ts",
      "packages/host/src/dom/testing/inspect.ts",
      "packages/host/src/dom/testing/keyboard.ts",
      "packages/host/src/dom/testing/reopen.ts"
    ],
    "typesOnly": [],
    "tests": ["packages/host/test/features/dom-testing/check-blocks.test.ts", "packages/host/test/features/react/data-only-child.test.ts"],
    "pending": "trusted fixture and three-browser qualification; no production or accessibility-tree audit claim",
    "forbiddenPackages": ["@get-modular/assembly", "@get-modular/core", "@get-modular/effect", "effect"]
  },
  {
    "id": "react",
    "classification": "adapter",
    "execution": "borrowed-client-and-page",
    "sourceRoot": "packages/host/src/react",
    "sources": [
      "packages/host/src/react/context.ts",
      "packages/host/src/react/contracts.ts",
      "packages/host/src/react/drawn-components.ts",
      "packages/host/src/react/failure.ts",
      "packages/host/src/react/host.ts",
      "packages/host/src/react/index.ts",
      "packages/host/src/react/loader.ts",
      "packages/host/src/react/native-field.ts",
      "packages/host/src/react/place.ts",
      "packages/host/src/react/view.ts"
    ],
    "typesOnly": [],
    "tests": [
      "packages/host/test/features/react/failures.test.ts",
      "packages/host/test/features/react/lifetime.test.ts"
    ],
    "pending": "fixture native field and portal qualification, installed React lifecycle and browser qualification",
    "forbiddenPackages": []
  },
  {
    "id": "place-choices",
    "classification": "composed",
    "execution": "native-effect",
    "sourceRoot": "packages/host/src/features/place-choices",
    "sources": [
      "packages/host/src/features/place-choices/composition/place-choices.contracts.ts",
      "packages/host/src/features/place-choices/composition/place-choices.declaration.ts",
      "packages/host/src/features/place-choices/composition/place-choices.module.ts",
      "packages/host/src/features/place-choices/composition/place-choices.group.ts"
    ],
    "typesOnly": [],
    "tests": [
      "packages/host/test/features/place-choices/place-choices.test.ts",
      "packages/host/test/bindings/place-choices.ts",
      "packages/host/test/root/view-commands.test.ts"
    ],
    "pending": "H3 grants lifetime, D4 running generation capture and installed view command qualification",
    "forbiddenPackages": []
  },
  {
    "id": "newer-versions",
    "classification": "composed",
    "execution": "native-effect",
    "sourceRoot": "packages/host/src/features/newer-versions",
    "sources": [
      "packages/host/src/features/newer-versions/composition/newer-versions.contracts.ts",
      "packages/host/src/features/newer-versions/composition/newer-versions.declaration.ts",
      "packages/host/src/features/newer-versions/composition/newer-versions.module.ts",
      "packages/host/src/features/newer-versions/composition/newer-versions.group.ts",
      "packages/host/src/features/newer-versions/application/use-cases/find-newer-versions.ts"
    ],
    "typesOnly": [],
    "tests": [
      "packages/host/test/features/newer-versions/newer-versions.module.test.ts",
      "packages/host/test/bindings/newer-versions.ts"
    ],
    "pending": "hint-only metadata and stale-source checks, I7 root wiring and actual installed qualification",
    "forbiddenPackages": []
  },
  {
    "id": "root-lifetime",
    "classification": "composed",
    "execution": "native-effect",
    "sourceRoot": "packages/host/src/features/root-lifetime",
    "sources": [
      "packages/host/src/features/root-lifetime/index.ts",
      "packages/host/src/features/root-lifetime/composition/root-lifetime.contracts.ts",
      "packages/host/src/features/root-lifetime/composition/root-lifetime.declaration.ts",
      "packages/host/src/features/root-lifetime/composition/root-lifetime.module.ts",
      "packages/host/src/features/root-lifetime/composition/root-lifetime.group.ts",
      "packages/host/src/features/root-lifetime/contracts/lifetime.ts",
      "packages/host/src/features/root-lifetime/application/records/lifetimes.ts"
    ],
    "typesOnly": [
      "packages/host/src/features/root-lifetime/index.ts"
    ],
    "tests": [
      "packages/host/test/features/root-lifetime/root-lifetime.module.test.ts",
      "packages/host/test/features/root-lifetime/lifetime.test.ts",
      "packages/host/test/bindings/root-lifetime.ts",
      "packages/host/test/root/lifetime-revisions.test.ts",
      "packages/host/test/root/root-retirement.test.ts"
    ],
    "pending": "joined nested authority, original retirement acknowledgement and recovery qualification",
    "forbiddenPackages": []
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
const INTEGRATION_EVIDENCE = [
  "packages/host/src/composition/host.modules.ts",
  "packages/host/test/composition/version-application/graph.ts",
  "packages/host/test/composition/plugin-states-revision.test.ts",
  "packages/host/test/root/guarded-states-revision.test.ts",
  "packages/host/test/features/installations/state-corruption.test.ts",
  "packages/host/test/root/guarded-states-objects.test.ts",
  "packages/host/test/root/held-nested.test.ts",
  "packages/host/test/root/typed-app-call.test.ts",
    "packages/host/test/root/typed-call-revisions.test.ts",
    "packages/host/test/features/calls/captured.test.ts",
  "packages/host/test/root/reviewed-install.test.ts",
  "packages/host/test/root/version-application.test.ts",
  "packages/host/test/root/close-owner.test.ts",
  "packages/host/test/features/commands/close-owner.test.ts",
  "packages/host/test/features/running/live-update.test.ts",
  "packages/host/test/features/running/update-close.test.ts",
  "packages/host/test/features/running/retirement.test.ts",
  "packages/host/test/features/running/native-lifetime.test.ts",
  "packages/host/test/features/actions/collect.test.ts",
  "packages/host/test/features/access/access.module.test.ts",
  "packages/host/test/features/grants/lifetime.test.ts",
  "packages/host/test/root/collect-authorization.test.ts"
];
const COMMAND = "node architecture/checks/host-consumer-profile.ts && node --test tests/host-consumer-profile.test.ts";

export interface HostProfileInput {
  readonly profile: unknown;
  readonly titleProfile: unknown;
  readonly workspace: unknown;
  readonly manifest: unknown;
  readonly hostManifest: unknown;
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
  const hostExports = object(object(input.hostManifest, "host manifest").exports, "host exports");
  const hostScripts = object(object(input.hostManifest, "host manifest").scripts, "host scripts");
  requireCondition(hostScripts.test === 'node --test --test-concurrency=1 "test/**/*.test.ts"',
    "Host claim tests must stay in normal test selection");
  requireCondition(isDeepStrictEqual(hostExports["./dom/testing"], {
    types: "./dist/dom/testing/index.d.ts",
    import: "./dist/dom/testing/index.js",
  }), "fixture DOM testing export differs");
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
    integrationEvidence: INTEGRATION_EVIDENCE,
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
  external: readonly { readonly from: string; readonly specifier: string }[],
): void {
  requireCondition(files.filter(path => path.endsWith(".declaration.ts")).every(path => DECLARATIONS.includes(path)),
    "unknown scoped declaration");
  for (const boundary of BOUNDARIES) {
    const actual = files.filter(path => path.startsWith(`${boundary.sourceRoot}/`));
    requireCondition(boundary.sources.every(path => actual.includes(path)), `${boundary.id} is missing a classified source`);
    if (boundary.classification === "contracts-only") {
      requireCondition(isDeepStrictEqual([...actual].sort(), [...boundary.sources].sort()),
        `${boundary.id} contracts-only scope has an unknown source`);
    }
    if (boundary.classification === "adapter" || boundary.classification === "fixed-feature") {
      requireCondition(!actual.some(path => /\.(?:declaration|module|group|root)\.ts$/u.test(path)),
        `${boundary.id} ${boundary.classification} cannot own a composition graph`);
    }
    const references = external.filter(reference => reference.from.startsWith(`${boundary.sourceRoot}/`));
    requireCondition(!references.some(reference => boundary.forbiddenPackages.some(name =>
      reference.specifier === name || reference.specifier.startsWith(`${name}/`))),
    `${boundary.id} imports a forbidden composition or executor package`);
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
  validateHostBoundarySources(graph.files, graph.runtimeExports, graph.external);
}

export async function readHostProfileInput(root: string): Promise<HostProfileInput> {
  const read = (path: string) => readFile(join(root, path), "utf8");
  return {
    profile: parseStrictJson(await read(HOST_PROFILE_PATH)),
    titleProfile: parseStrictJson(await read(TITLE_PROFILE_PATH)),
    workspace: parseYaml(await read("pnpm-workspace.yaml")),
    manifest: parseStrictJson(await read("package.json")),
    hostManifest: parseStrictJson(await read("packages/host/package.json")),
    evidenceSha256: createHash("sha256").update(await readFile(join(root, EVIDENCE.path))).digest("hex"),
  };
}

export async function checkHostConsumerProfile(root: string): Promise<void> {
  validateHostConsumerProfile(await readHostProfileInput(root));
  const features = await readdir(join(root, HOST_SOURCE, "features"), { withFileTypes: true });
  validateHostFeatureInventory(features.filter(entry => entry.isDirectory()).map(entry => entry.name));
  await Promise.all([...ROOTS, ...NATIVE_TESTS, ...INTEGRATION_EVIDENCE, ...BOUNDARIES.flatMap(boundary => boundary.tests)].map(path => readFile(join(root, path), "utf8")));
  const graph = await checkHostModules(root);
  validateHostCompositionInventory(graph.files);
  validateHostBoundarySources(graph.files, graph.runtimeExports, graph.external);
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
