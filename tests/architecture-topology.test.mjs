import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { validateBuiltPackageArtifacts } from "../architecture/checks/package-artifacts.mjs";
import {
  CONFORMANCE_VERSION,
  loadAcceptedDecisionEntries,
  loadAcceptedDecisionIds,
  loadPackagePolicy,
  materializationPlanPath,
  packageAdmissionGateId,
  packageAdmissionPath,
  packagePublicationGateId,
  statusCrossChecksWithAcceptedLedger,
} from "../architecture/checks/package-policy.mjs";
import {
  isFilesystemPathInside,
  publishedManifestErrors,
  validatePackageTopology as validateRepositoryPackageTopology,
} from "../architecture/checks/package-topology.mjs";
import { analyzeSource } from "../architecture/checks/source-safety.mjs";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));
const acceptedOwner = async (id) => ({
  id,
  type: "adr",
  status: "accepted",
  supersededBy: [],
  packageOwnership: [
    {
      packageId: "module.example",
      packageName: "@agent-teams/example",
      packagePath: "packages/example",
      semanticClassification: "ordinary-library",
      features: ["example"],
    },
  ],
});
const acceptedOwners = async () => [await acceptedOwner("ADR-0099")];
const noTrackedPackagePaths = async () => [];

test("package owner status is cross-checked against the accepted-decision ledger", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-decision-ledger-"));
  try {
    await writeFixture(
      root,
      "architecture/decisions/accepted-decisions.json",
      JSON.stringify({
        schemaVersion: 1,
        algorithm: "sha256",
        decisions: [
          {
            id: "ADR-0099",
            path: "docs/decisions/0099-owner.md",
            immutableDigest: `sha256:${"a".repeat(64)}`,
          },
        ],
      }),
    );
    const acceptedIds = await loadAcceptedDecisionIds(root);
    const acceptedEntries = await loadAcceptedDecisionEntries(root);
    const document = (status, repositoryPath = "docs/decisions/0099-owner.md") => ({
      id: "ADR-0099",
      metadata: { id: "ADR-0099", type: "adr", status },
      repositoryPath,
    });
    assert.equal(statusCrossChecksWithAcceptedLedger(document("accepted"), acceptedIds), true);
    assert.equal(statusCrossChecksWithAcceptedLedger(document("proposed"), acceptedIds), false);
    assert.equal(statusCrossChecksWithAcceptedLedger(document("accepted"), acceptedEntries), true);
    assert.equal(
      statusCrossChecksWithAcceptedLedger(
        document("accepted", "docs/decisions/0099-moved.md"),
        acceptedEntries,
      ),
      false,
    );
    assert.equal(
      statusCrossChecksWithAcceptedLedger(
        { id: "ADR-0100", metadata: { id: "ADR-0100", type: "adr", status: "accepted" } },
        acceptedIds,
      ),
      false,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

async function fixtureMaterializationPlan(_root, entry) {
  const operation = (path, value) => ({
    kind: "materialize-file",
    path: `${entry.path}/${path}`,
    after: { contentBase64: Buffer.from(`${value}\n`).toString("base64") },
  });
  return {
    compiler: { id: "@agent-teams/engineering-foundation" },
    target: {
      id: entry.id,
      path: entry.path,
      packageName: entry.package_name,
      role: entry.role,
      ownerDocument: { id: entry.owner_document },
    },
    operations: [
      operation("package.json", packageManifest()),
      operation("tsconfig.json", packageTsconfig()),
    ],
  };
}

function validatePackageTopology(options) {
  return validateRepositoryPackageTopology({
    ...options,
    loadMaterializationPlan: options.loadMaterializationPlan ?? fixtureMaterializationPlan,
    listEffectiveOwners: options.listEffectiveOwners ?? (async () => []),
    readTrackedPackagePaths: options.readTrackedPackagePaths ?? noTrackedPackagePaths,
    verifyAdmissionEvidence:
      options.verifyAdmissionEvidence ??
      (async ({ request }) => ({
        ...request,
        outcome: "satisfied",
      })),
  });
}

async function writeFixture(root, path, contents) {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

async function writeFeatureEntrypoint(root) {
  await writeFixture(
    root,
    "packages/example/src/index.ts",
    'export * from "./features/example/index.js";\n',
  );
  await writeFixture(
    root,
    "packages/example/src/features/example/index.ts",
    'export * from "./capability.js";\n',
  );
}

function packageManifest() {
  return JSON.stringify({
    name: "@agent-teams/example",
    version: "0.1.0",
    description: "Example package.",
    license: "Apache-2.0",
    repository: {
      type: "git",
      url: "git+https://github.com/agent-teams-ai/extension-foundation.git",
      directory: "packages/example",
    },
    type: "module",
    scripts: {
      build: "tsc --project tsconfig.json --pretty false",
      check: "pnpm run clean && pnpm run typecheck && pnpm run build && pnpm run test",
      clean:
        "node -e \"const fs=require('node:fs'); for (const path of ['dist','.cache']) fs.rmSync(path, { recursive: true, force: true })\"",
      prepack: "pnpm run clean && pnpm run build",
      test: "node --test --test-concurrency=1",
      typecheck: "tsc --project tsconfig.json --noEmit --pretty false",
    },
    exports: {
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
    },
    files: ["dist", "CHANGELOG.md"],
    agentTeamsArchitecture: {
      role: "foundation-component",
      ownerDocument: "ADR-0099",
    },
    engines: { node: ">=24.22.3 <25 || >=26.12.1 <27" },
    publishConfig: { access: "public", provenance: true },
  });
}

function packageCatalog() {
  return JSON.stringify({
    version: 1,
    packages: [
      {
        id: "module.example",
        role: "foundation-component",
        path: "packages/example",
        package_name: "@agent-teams/example",
        owner_document: "ADR-0099",
      },
    ],
  });
}

function packageAdmission() {
  return {
    schema_version: 4,
    admission_basis: "public-spi",
    package_id: "module.example",
    owner_repository: "agent-teams-ai/extension-foundation",
    extraction_decision: "ADR-0099",
    neutrality_claim: "The capability contains no product-owned language or runtime authority.",
    release_policy: "Exact SemVer with immutable packed-artifact evidence.",
    semantic_classification: "ordinary-library",
    semantic_extraction_decision: "not-applicable",
    conformance_version: "1.0.0",
    consumer_evidence: [
      {
        consumer_id: "consumer.alpha",
        implementation_id: "implementation.alpha",
        consumer_repository: "agent-teams-ai/consumer-alpha",
        evidence_kind: "product-slice",
        source_revision: "1111111111111111111111111111111111111111",
        conformance_result: "passed",
        evidence_reference: `docs/evidence/consumer-alpha.json#sha256=${"a".repeat(64)}`,
      },
      {
        consumer_id: "consumer.beta",
        implementation_id: "implementation.beta",
        consumer_repository: "agent-teams-ai/consumer-beta",
        evidence_kind: "independent-conformance",
        source_revision: "2222222222222222222222222222222222222222",
        conformance_result: "passed",
        evidence_reference: `docs/evidence/consumer-beta.json#sha256=${"b".repeat(64)}`,
      },
    ],
  };
}

function packageTsconfig(compilerOptions = {}) {
  return JSON.stringify({
    extends: "../../tsconfig.json",
    compilerOptions: {
      composite: true,
      declaration: true,
      declarationMap: true,
      noEmit: false,
      outDir: "dist",
      rootDir: "src",
      tsBuildInfoFile: ".cache/tsconfig.tsbuildinfo",
      ...compilerOptions,
    },
    include: ["src/**/*.ts", "src/**/*.tsx", "src/**/*.mts", "src/**/*.cts"],
  });
}

function featureAssertionTest() {
  return 'import assert from "node:assert/strict";\nimport test from "node:test";\nimport * as feature from "../../../src/features/example/index.ts";\ntest("feature exports runtime capability", () => { assert.ok(Object.keys(feature).length > 0); });\n';
}

function assertionWithoutFeatureImport() {
  return 'import assert from "node:assert/strict";\nimport test from "node:test";\ntest("unrelated assertion", () => { assert.equal(1, 1); });\n';
}

function sourcePolicy({ packageBoundary = false } = {}) {
  const boundaries = [];
  if (packageBoundary) {
    boundaries.push({
      id: "package.module.example",
      dependencyMode: "runtime",
      roots: ["packages/example/src/index.ts"],
      entrypoints: ["packages/example/src/index.ts"],
      allow: {
        boundaries: ["package.module.example.feature.example"],
        packages: [],
        builtins: [],
        runtimeReferences: [],
      },
    });
    boundaries.push({
      id: "package.module.example.feature.example",
      dependencyMode: "runtime",
      roots: ["packages/example/src/features/example"],
      entrypoints: ["packages/example/src/features/example/index.ts"],
      allow: { boundaries: [], packages: [], builtins: [], runtimeReferences: [] },
    });
    boundaries.push({
      id: "package.module.example.feature.example.test",
      dependencyMode: "development",
      roots: ["packages/example/test/features/example"],
      entrypoints: [],
      allow: {
        boundaries: ["package.module.example.feature.example"],
        packages: [],
        builtins: ["node:assert/strict", "node:test"],
        runtimeReferences: [],
      },
    });
  }
  return JSON.stringify({
    schemaVersion: 1,
    workspace: { kind: "pnpm", manifest: "pnpm-workspace.yaml" },
    governedRoots: packageBoundary ? ["packages/example/src", "packages/example/test"] : [],
    boundaries,
  });
}

async function writeArchitecture(
  root,
  { catalog = '{"version":1,"packages":[]}', packageBoundary = false, policy } = {},
) {
  await writeFixture(root, "architecture/package-catalog.json", `${catalog}\n`);
  await writeFixture(
    root,
    "architecture/package-policy-catalog.json",
    `${JSON.stringify({ version: 1, packages: policy ?? Object.fromEntries((JSON.parse(catalog).packages ?? [])
      .map((entry) => [entry.id, { policy: "library", released: true, features: ["example"] }])) })}\n`,
  );
  for (const entry of JSON.parse(catalog).packages ?? []) {
    const admission = {
      ...packageAdmission(),
      package_id: entry.id,
      extraction_decision: entry.owner_document,
    };
    const encodedId = [...entry.id]
      .map((character) => (character === "." ? "-dot-" : character === "-" ? "-dash-" : character))
      .join("");
    await writeFixture(
      root,
      `architecture/package-admissions/${encodedId}.json`,
      `${JSON.stringify(admission)}\n`,
    );
  }
  await writeFixture(
    root,
    "architecture/foundation/scaffolding.yaml",
    `schemaVersion: 1
compositions:
  - id: fixture
    targetRoles: [foundation-component, integration-adapter, testing-support]
`,
  );
  await writeFixture(
    root,
    "architecture/foundation/source-dependencies.yaml",
    `${sourcePolicy({ packageBoundary })}\n`,
  );
  await writeFixture(
    root,
    "node_modules/stack-toolchain/presets/typescript/node.json",
    '{"compilerOptions":{"module":"nodenext","moduleResolution":"nodenext","target":"es2024","strict":true}}\n',
  );
  await writeFixture(
    root,
    "tsconfig.json",
    '{"extends":"stack-toolchain/presets/typescript/node.json","compilerOptions":{"composite":true,"noEmit":true},"files":[]}\n',
  );
}

test("repository structural topology uses an explicitly injected unit admission receipt", async () => {
  // The separate architecture:topology:check CLI verifies actual admission evidence.
  assert.deepEqual(await validateRepositoryPackageTopology({
    root: repositoryRoot,
    verifyAdmissionEvidence: async ({ request }) => ({ ...request, outcome: "satisfied" }),
  }), []);
});

test("the owned catalog test edge remains public and development-only", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-catalog-test-edge-"));
  const entry = {
    id: "extension.node-catalog", role: "integration-adapter", path: "packages/node-catalog",
    package_name: "@extension-foundation/node-catalog", owner_document: "ADR-0017",
  };
  const adapt = text => text.replaceAll("module.example", entry.id).replaceAll("packages/example", entry.path)
    .replaceAll("feature.example", "feature.verified-catalog").replaceAll("features/example", "features/verified-catalog");
  try {
    await writeArchitecture(root, { catalog: JSON.stringify({ version: 1, packages: [entry] }) });
    const policy = JSON.parse(adapt(sourcePolicy({ packageBoundary: true })));
    const featureId = `package.${entry.id}.feature.verified-catalog`;
    const testBoundary = policy.boundaries.find(boundary => boundary.id === `${featureId}.test`);
    testBoundary.allow.boundaries.push("package.extension.catalog");
    const manifest = JSON.parse(packageManifest());
    manifest.name = entry.package_name;
    manifest.agentTeamsArchitecture = { role: entry.role, ownerDocument: entry.owner_document };
    manifest.repository.directory = entry.path;
    const config = JSON.parse(packageTsconfig()); config.extends = "../../tsconfig.node-adapter.json";
    await writeFixture(root, `${entry.path}/package.json`, JSON.stringify(manifest));
    await writeFixture(root, `${entry.path}/tsconfig.json`, JSON.stringify(config));
    await writeFixture(root, "tsconfig.node-adapter.json", JSON.stringify({ extends: "./tsconfig.json", compilerOptions: { types: ["node"] } }));
    await writeFixture(root, `${entry.path}/src/index.ts`, 'export * from "./features/verified-catalog/index.ts";\n');
    await writeFixture(root, `${entry.path}/src/features/verified-catalog/index.ts`, 'export * from "./capability.ts";\n');
    await writeFixture(root, `${entry.path}/src/features/verified-catalog/capability.ts`, "export const capability = true;\n");
    await writeFixture(root, `${entry.path}/test/features/verified-catalog/capability.test.ts`, adapt(featureAssertionTest()));
    const owner = {
      id: "ADR-0017", type: "adr", status: "accepted", supersededBy: [],
      packageOwnership: [{ packageId: entry.id, packageName: entry.package_name, packagePath: entry.path,
        semanticClassification: "ordinary-library", features: ["verified-catalog"] }],
    };
    const check = async () => {
      await writeFixture(root, "architecture/foundation/source-dependencies.yaml", JSON.stringify(policy));
      return validatePackageTopology({ root, resolveOwner: async () => owner,
        loadMaterializationPlan: async () => ({
          compiler: { id: "@agent-teams/engineering-foundation" },
          target: { id: entry.id, path: entry.path, packageName: entry.package_name, role: entry.role, ownerDocument: { id: entry.owner_document } },
          operations: [["package.json", manifest], ["tsconfig.json", config]].map(([path, value]) => ({
            kind: "materialize-file", path: `${entry.path}/${path}`,
            after: { contentBase64: Buffer.from(JSON.stringify(value)).toString("base64") },
          })),
        }),
      });
    };
    assert.deepEqual(await check(), []);
    testBoundary.allow.boundaries.push("package.extension.catalog.feature.catalog-resolution");
    assert.ok((await check()).some(error => error.includes(`requires development boundary ${featureId}.test`)));
    testBoundary.allow.boundaries.pop();
    testBoundary.dependencyMode = "runtime";
    assert.ok((await check()).some(error => error.includes(`requires development boundary ${featureId}.test`)));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("published manifests keep the 0.x line and the exact registry identity", () => {
  const valid = JSON.parse(packageManifest());
  assert.deepEqual(publishedManifestErrors("packages/example", valid), []);
  const rejected = (change) => {
    const manifest = structuredClone(valid);
    change(manifest);
    return publishedManifestErrors("packages/example", manifest);
  };
  for (const version of ["1.0.0", "0.1.0-rc.1", "0.01.0", "0.1"]) {
    assert.deepEqual(rejected((manifest) => { manifest.version = version; }),
      ["packages/example: package version must be a stable 0.x release"], version);
  }
  for (const value of [true, false]) {
    assert.deepEqual(rejected((manifest) => { manifest.private = value; }),
      ["packages/example: published package must not declare private"]);
  }
  assert.deepEqual(rejected((manifest) => { manifest.repository.directory = "packages/other"; }),
    ["packages/example: package repository must name this repository and package directory"]);
  assert.deepEqual(rejected((manifest) => { manifest.publishConfig.provenance = false; }),
    ["packages/example: package publishConfig must select public access with provenance"]);
  assert.deepEqual(rejected((manifest) => { manifest.publishConfig.registry = "https://example.invalid/"; }),
    ["packages/example: package publishConfig must select public access with provenance"]);
  assert.deepEqual(rejected((manifest) => { manifest.engines.node = ">=24"; }),
    ["packages/example: package engines must equal the qualified Node runtimes"]);
});

test("materialization plan paths are deterministic and collision-free for catalog punctuation", () => {
  assert.equal(
    materializationPlanPath({ id: "module.example-adapter" }),
    "architecture/scaffolding-plans/module-dot-example-dash-adapter.json",
  );
  assert.notEqual(
    materializationPlanPath({ id: "module.example" }),
    materializationPlanPath({ id: "module-example" }),
  );
});

test("topology rejects unregistered and reserved-only packages", async () => {
  const unregistered = await mkdtemp(join(tmpdir(), "extension-topology-unregistered-"));
  const reserved = await mkdtemp(join(tmpdir(), "extension-topology-reserved-"));
  try {
    await writeArchitecture(unregistered);
    await writeFixture(
      unregistered,
      "packages/unknown/package.json",
      '{"name":"@agent-teams/unknown","type":"module"}\n',
    );
    assert.deepEqual(
      await validatePackageTopology({ root: unregistered, resolveOwner: acceptedOwner }),
      [
        "packages/unknown/package.json: file is outside every cataloged package",
        "packages/unknown: materialized package is absent from the package catalog",
      ],
    );

    await writeArchitecture(reserved, { catalog: packageCatalog(), packageBoundary: true });
    assert.deepEqual(
      await validatePackageTopology({ root: reserved, resolveOwner: acceptedOwner }),
      [
        "packages/example: catalog entry must be materialized with its real feature slice in the same change",
      ],
    );
  } finally {
    await rm(unregistered, { recursive: true, force: true });
    await rm(reserved, { recursive: true, force: true });
  }
});

test("topology requires feature ownership and rejects root-level layer leakage", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-feature-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(root, "packages/example/tsconfig.json", `${packageTsconfig()}\n`);
    await writeFixture(
      root,
      "packages/example/src/index.ts",
      'export * from "./features/example/index.js";\n',
    );
    await writeFeatureEntrypoint(root);
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      "packages/example: feature example requires an executable assertion over a value imported from its feature entrypoint",
    ]);

    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const example = true;\n",
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "packages/example: feature example requires an executable assertion over a value imported from its feature entrypoint",
    ]);
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), []);

    await writeFixture(root, "packages/example/src/adapters/cordis.ts", "export {};\n");
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "packages/example/src/adapters/cordis.ts: code must be runtime TypeScript under src/features or test evidence under test/features",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology requires public reachability and tests through the feature entrypoint", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-reachability-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(root, "packages/example/tsconfig.json", `${packageTsconfig()}\n`);
    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const example = true;\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), []);
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      'import test from "node:test";\nimport * as feature from "../../../src/features/example/index.ts";\ntest("no observation", () => { void feature; });\n',
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example requires an executable assertion over a value imported from its feature entrypoint",
      ),
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    assert.ok(
      (
        await validatePackageTopology({
          root,
          resolveOwner: acceptedOwner,
          loadMaterializationPlan: async () => {
            throw new Error("materialization plan missing");
          },
        })
      ).includes("packages/example: materialization plan missing"),
    );

    await writeFixture(root, "packages/example/src/index.ts", "export {};\n");
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: public package export must reach feature example through its index.ts entrypoint",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/index.ts",
      'export * from "./features/example/index.js";\n',
    );
    await writeFixture(root, "packages/example/src/features/example/index.ts", "export {};\n");
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/index.ts",
      'export * from "./features/example/index.js";\nexport * from "./features/example/capability.js";\n',
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );
    await writeFixture(
      root,
      "packages/example/src/index.ts",
      'export * from "./features/example/index.js";\n',
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * from "./barrel.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "const implementation = true;\nexport default implementation;\n",
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/barrel.ts",
      'export { default } from "./capability.js";\n',
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * as default from "./capability.js";\n',
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export { placeholder } from "./capability.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const hidden = true;\nexport function placeholder() {}\n",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * from "./capability.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "const implementation = true;\nexport default implementation;\n",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'import { capability as implementation } from "./capability.js";\nexport { implementation as capability };\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const capability = true;\n",
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), []);

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export { placeholder as capability } from "./placeholder.js";\nexport * from "./capability.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/placeholder.ts",
      "export function placeholder() {}\n",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * from "./capability.js";\nexport * from "./other.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/other.ts",
      "export const capability = true;\n",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * from "./ambiguous.js";\nexport * from "./good.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/ambiguous.ts",
      'export * from "./capability.js";\nexport * from "./other.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/good.ts",
      'export { capability } from "./capability.js";\n',
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * from "./capability.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export default function capability() { return true; }\nexport { capability };\n",
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), []);

    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * from "./barrel-a.js";\nexport * from "./barrel-b.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/barrel-a.ts",
      'export { default as capability } from "./capability.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/barrel-b.ts",
      'export { capability } from "./capability.js";\n',
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), []);

    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export let capability = false;\nexport default capability;\ncapability = true;\n",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/index.ts",
      'export * from "./features/example/index.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'export * as example from "./capability.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const capability = true;\n",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/index.ts",
      'export { default as example } from "./features/example/index.js";\n',
    );
    await writeFixture(
      root,
      "packages/example/src/features/example/index.ts",
      'import { capability as implementation } from "./capability.js";\nexport default implementation;\n',
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), []);

    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const example = true;\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      assertionWithoutFeatureImport(),
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example requires an executable assertion over a value imported from its feature entrypoint",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology rejects packages without an explicit runtime source boundary", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-boundary-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog() });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(root, "packages/example/tsconfig.json", `${packageTsconfig()}\n`);
    await writeFixture(root, "packages/example/src/index.ts", "export {};\n");
    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const example = true;\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: requires a closed public boundary package.module.example over packages/example/src",
      "module.example: feature example requires runtime boundary package.module.example.feature.example",
      "module.example: feature example requires development boundary package.module.example.feature.example.test",
      "module.example: packages/example/src and packages/example/test must be explicit governed roots",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology rejects missing or unapproved package ownership", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-owner-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(root, "packages/example/tsconfig.json", `${packageTsconfig()}\n`);
    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const example = true;\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    const proposedOwner = async (id) => ({
      id,
      type: "adr",
      status: "proposed",
      supersededBy: [],
      packageOwnership: [],
    });
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: proposedOwner }), [
      "module.example: owner_document must be one effective accepted ADR bound to this exact package and its features",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology rejects effective ADR ownership without an exact catalog entry", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-reverse-owner-"));
  try {
    await writeArchitecture(root);
    assert.deepEqual(
      await validatePackageTopology({
        root,
        resolveOwner: acceptedOwner,
        listEffectiveOwners: acceptedOwners,
      }),
      ["ADR-0099: package ownership module.example requires one exact package catalog entry"],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology rejects rogue source and reverse package-boundary declarations", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-reverse-"));
  try {
    await writeArchitecture(root);
    const policy = JSON.parse(sourcePolicy());
    policy.governedRoots.push("packages/rogue/src");
    policy.boundaries.push({
      id: "package.module.rogue",
      dependencyMode: "runtime",
      roots: ["packages/rogue/src"],
      entrypoints: ["packages/rogue/src/index.ts"],
      allow: { boundaries: [], packages: [], builtins: [], runtimeReferences: [] },
    });
    await writeFixture(
      root,
      "architecture/foundation/source-dependencies.yaml",
      `${JSON.stringify(policy)}\n`,
    );
    await writeFixture(root, "packages/rogue/src/index.ts", "export const escaped = true;\n");
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "package.module.rogue: package boundary has no matching catalog feature role",
      "packages/rogue/src: governed package root has no matching catalog entry",
      "packages/rogue/src/index.ts: file is outside every cataloged package",
    ]);

    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    const ownedPolicy = JSON.parse(sourcePolicy({ packageBoundary: true }));
    ownedPolicy.boundaries.push({
      id: "package.module.example.feature.undeclared",
      dependencyMode: "runtime",
      roots: ["packages/example/src/features/undeclared"],
      entrypoints: ["packages/example/src/features/undeclared/index.ts"],
      allow: { boundaries: [], packages: [], builtins: [], runtimeReferences: [] },
    });
    await writeFixture(
      root,
      "architecture/foundation/source-dependencies.yaml",
      `${JSON.stringify(ownedPolicy)}\n`,
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "package.module.example.feature.undeclared: package boundary has no matching catalog feature role",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology fails closed on dependency forms the shared source graph does not model", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-source-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(
      root,
      "packages/example/tsconfig.json",
      `${packageTsconfig({ paths: { "#/*": ["src/*"] } })}\n`,
    );
    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const capability = true;\nconst load = eval;\nload('import(\"hidden\")');\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "packages/example/src/features/example/capability.ts: eval-based module loading is prohibited until the shared source graph models it",
      "packages/example/tsconfig.json: config differs from the reviewed Foundation materialization plan",
      "packages/example/tsconfig.json: compilerOptions.paths is prohibited until the shared source graph models it",
    ]);

    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      'export const capability = true;\neval("import(\\\"hidden\\\")");\n',
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "packages/example/src/features/example/capability.ts: eval-based module loading is prohibited until the shared source graph models it",
      "packages/example/tsconfig.json: config differs from the reviewed Foundation materialization plan",
      "packages/example/tsconfig.json: compilerOptions.paths is prohibited until the shared source graph models it",
    ]);

    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      'export async function loadCapability() { return import("node:fs"); }\n',
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "packages/example/src/features/example/capability.ts: dynamic module loading is prohibited until the shared source graph models it",
      "packages/example/tsconfig.json: config differs from the reviewed Foundation materialization plan",
      "packages/example/tsconfig.json: compilerOptions.paths is prohibited until the shared source graph models it",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("catalog root rejects unknown and duplicate fields", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-catalog-shape-"));
  try {
    await writeArchitecture(root, { catalog: '{"version":1,"packages":[],"future":true}' });
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "architecture/package-catalog.json must contain exactly version 1 and a packages array",
    ]);
    await writeFixture(
      root,
      "architecture/package-catalog.json",
      '{"version":1,"version":1,"packages":[]}\n',
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "package policy: DUPLICATE_JSON_KEY:version",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test(
  "package catalog authority cannot be a symbolic link",
  {
    skip:
      process.platform === "win32"
        ? "file symlink creation requires elevated Windows privileges"
        : false,
  },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "extension-topology-catalog-link-"));
    const outside = await mkdtemp(join(tmpdir(), "extension-topology-catalog-outside-"));
    try {
      await writeArchitecture(root);
      await writeFixture(outside, "catalog.json", `${packageCatalog()}\n`);
      await rm(join(root, "architecture/package-catalog.json"));
      await symlink(
        join(outside, "catalog.json"),
        join(root, "architecture/package-catalog.json"),
        "file",
      );

      await assert.rejects(
        loadPackagePolicy(root),
        /package catalog must be a real regular file, not a symbolic link/u,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(outside, { recursive: true, force: true });
    }
  },
);

test("package catalog authority cannot traverse a symbolic-link directory", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-catalog-parent-link-"));
  const outside = await mkdtemp(join(tmpdir(), "extension-topology-catalog-parent-outside-"));
  try {
    await writeArchitecture(outside);
    await symlink(
      join(outside, "architecture"),
      join(root, "architecture"),
      process.platform === "win32" ? "junction" : "dir",
    );

    await assert.rejects(
      loadPackagePolicy(root),
      /authority path ancestors must be real directories, not symbolic links/u,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("workspace package selectors use shell-neutral quoting", async () => {
  const manifest = JSON.parse(await readFile(join(repositoryRoot, "package.json"), "utf8"));
  for (const script of [manifest.scripts["packages:check"], manifest.scripts.typecheck]) {
    assert.match(script, /--filter "\.\/packages\/\*\*"/u);
    assert.doesNotMatch(script, /--filter '\.\/packages\/\*\*'/u);
  }
});

test("invalid package identities fail before admission evidence is read", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-invalid-package-id-"));
  const invalidEntry = {
    id: "../probe",
    role: "foundation-component",
    path: "packages/example",
    package_name: "@agent-teams/example",
    owner_document: "ADR-0099",
  };
  const catalog = JSON.stringify({ version: 1, packages: [invalidEntry] });
  try {
    await writeArchitecture(root, { catalog });
    await writeFixture(
      root,
      packageAdmissionPath(invalidEntry),
      '{"broken":true,"broken":false}\n',
    );

    const policy = await loadPackagePolicy(root);
    assert.deepEqual(policy.errors, [
      "../probe: package id is invalid",
      "architecture/package-admissions/-dot--dot-: orphan admission evidence is not declared by architecture/package-catalog.json",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package admission fails closed without versioned independent evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-admission-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    const noVerifierErrors = await validateRepositoryPackageTopology({
      root,
      resolveOwner: acceptedOwner,
      listEffectiveOwners: async () => [],
      loadMaterializationPlan: fixtureMaterializationPlan,
      readTrackedPackagePaths: noTrackedPackagePaths,
    });
    assert.ok(
      noVerifierErrors.includes(
        "module.example: package admission requires an executable evidence verifier",
      ),
    );
    const unboundVerifierErrors = await validateRepositoryPackageTopology({
      root,
      resolveOwner: acceptedOwner,
      listEffectiveOwners: async () => [],
      loadMaterializationPlan: fixtureMaterializationPlan,
      readTrackedPackagePaths: noTrackedPackagePaths,
      verifyAdmissionEvidence: async () => true,
    });
    assert.ok(
      unboundVerifierErrors.includes(
        "module.example: executable evidence verifier returned an unbound or unsatisfied receipt",
      ),
    );
    await rm(join(root, "architecture/package-admissions/module-dot-example.json"));
    const missingErrors = await validatePackageTopology({ root, resolveOwner: acceptedOwner });
    assert.equal(missingErrors.length, 1);
    assert.match(missingErrors[0], /admission evidence is missing or invalid/);

    const duplicateAdmissionKey = JSON.stringify(packageAdmission()).replace(
      '"package_id":"module.example"',
      '"package_id":"module.example","package_id":"module.shadow"',
    );
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${duplicateAdmissionKey}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: admission evidence is missing or invalid: DUPLICATE_JSON_KEY:package_id",
    ]);

    const oneConsumer = packageAdmission();
    oneConsumer.consumer_evidence.pop();
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(oneConsumer)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: public-spi admission requires at least two evidence records",
    ]);

    const duplicateEvidenceRole = packageAdmission();
    duplicateEvidenceRole.consumer_evidence[1].evidence_kind = "product-slice";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(duplicateEvidenceRole)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: admission requires product-slice and independent-conformance evidence roles",
    ]);

    const independentLifecycle = packageAdmission();
    independentLifecycle.admission_basis = "independent-replacement-or-release-lifecycle";
    independentLifecycle.consumer_evidence.splice(1);
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(independentLifecycle)}\n`,
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, []);

    const semanticPackage = packageAdmission();
    semanticPackage.semantic_classification = "foundation-module-semantics";
    semanticPackage.semantic_extraction_decision = "ADR-0100";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(semanticPackage)}\n`,
    );
    const semanticPolicy = await loadPackagePolicy(root);
    assert.deepEqual(semanticPolicy.errors, []);
    assert.equal(
      packageAdmissionGateId(semanticPolicy.admissionsById.get("module.example")),
      "phase-3-module-semantic-package-admission",
    );
    assert.equal(
      packagePublicationGateId(semanticPolicy.admissionsById.get("module.example")),
      "phase-3-module-semantic-package-publication",
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "module.example: admission semantic classification must equal the accepted owner ADR declaration",
      ),
    );
    const semanticOwner = async (id) => {
      if (id === "ADR-0100") {
        return {
          id,
          type: "adr",
          status: "accepted",
          supersededBy: [],
          packageOwnership: [],
        };
      }
      const owner = await acceptedOwner(id);
      owner.packageOwnership[0].semanticClassification = "foundation-module-semantics";
      return owner;
    };
    let semanticVerificationRequest;
    const semanticTopologyErrors = await validatePackageTopology({
      root,
      resolveOwner: semanticOwner,
      verifyAdmissionEvidence: async ({ request }) => {
        semanticVerificationRequest = request;
        return { ...request, outcome: "satisfied" };
      },
    });
    assert.equal(
      semanticTopologyErrors.includes(
        "module.example: admission semantic classification must equal the accepted owner ADR declaration",
      ),
      false,
    );
    assert.equal(
      semanticVerificationRequest?.requiredGateId,
      "phase-3-module-semantic-package-admission",
    );
    assert.match(semanticVerificationRequest?.admissionRecordDigest ?? "", /^sha256:[0-9a-f]{64}$/);
    const wrongGateReceiptErrors = await validatePackageTopology({
      root,
      resolveOwner: semanticOwner,
      verifyAdmissionEvidence: async ({ request }) => ({
        ...request,
        requiredGateId: "phase-3-package-admission",
        outcome: "satisfied",
      }),
    });
    assert.ok(
      wrongGateReceiptErrors.includes(
        "module.example: executable evidence verifier returned an unbound or unsatisfied receipt",
      ),
    );
    const sameDecision = structuredClone(semanticPackage);
    sameDecision.semantic_extraction_decision = "ADR-0099";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(sameDecision)}\n`,
    );
    assert.ok(
      (await loadPackagePolicy(root)).errors.includes(
        "module.example: semantic extraction decision must be separate from the package owner decision",
      ),
    );
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(semanticPackage)}\n`,
    );
    const missingSemanticDecision = async (id) =>
      id === "ADR-0100" ? undefined : semanticOwner(id);
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: missingSemanticDecision })).includes(
        "module.example: semantic extraction decision must resolve to one separate effective accepted ADR",
      ),
    );

    const semanticOneConsumer = structuredClone(semanticPackage);
    semanticOneConsumer.admission_basis = "independent-replacement-or-release-lifecycle";
    semanticOneConsumer.consumer_evidence.splice(1);
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(semanticOneConsumer)}\n`,
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, [
      "module.example: foundation-module-semantics admission requires two distinct consumer identities",
      "module.example: foundation-module-semantics admission requires two independently authored implementation identities",
      "module.example: foundation-module-semantics admission requires product-slice and independent-conformance evidence roles",
    ]);

    const ordinaryWithSemanticDecision = packageAdmission();
    ordinaryWithSemanticDecision.semantic_extraction_decision = "ADR-0099";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(ordinaryWithSemanticDecision)}\n`,
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, [
      "module.example: ordinary-library admission must mark semantic extraction not-applicable",
    ]);
    assert.equal(packageAdmissionGateId(ordinaryWithSemanticDecision), "phase-3-package-admission");
    assert.equal(
      packagePublicationGateId(ordinaryWithSemanticDecision),
      "phase-3-package-publication",
    );

    const independentIsolation = structuredClone(independentLifecycle);
    independentIsolation.admission_basis = "independent-deployment-or-isolation";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(independentIsolation)}\n`,
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, []);

    const secondConsumer = packageAdmission();
    secondConsumer.admission_basis = "second-real-consumer";
    secondConsumer.consumer_evidence[1].evidence_kind = "product-slice";
    secondConsumer.consumer_evidence[1].implementation_id =
      secondConsumer.consumer_evidence[0].implementation_id;
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(secondConsumer)}\n`,
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, []);

    const unknownBasis = packageAdmission();
    unknownBasis.admission_basis = "self-reported-neutrality";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(unknownBasis)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: admission.admission_basis must identify one ADR-0013 package-admission basis",
    ]);

    const malformedOwner = packageAdmission();
    malformedOwner.owner_repository = null;
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(malformedOwner)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: admission.owner_repository must be a non-empty string",
      "module.example: admission.owner_repository must be a canonical lowercase owner/repository identity",
    ]);

    const sameConsumerImplementations = packageAdmission();
    sameConsumerImplementations.consumer_evidence[1].consumer_repository =
      sameConsumerImplementations.consumer_evidence[0].consumer_repository;
    sameConsumerImplementations.consumer_evidence[1].consumer_id =
      sameConsumerImplementations.consumer_evidence[0].consumer_id;
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(sameConsumerImplementations)}\n`,
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, []);

    const duplicateSecondConsumer = structuredClone(sameConsumerImplementations);
    duplicateSecondConsumer.admission_basis = "second-real-consumer";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(duplicateSecondConsumer)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: second-real-consumer admission requires two distinct consumer identities",
    ]);

    const duplicateImplementation = structuredClone(sameConsumerImplementations);
    duplicateImplementation.consumer_evidence[1].implementation_id =
      duplicateImplementation.consumer_evidence[0].implementation_id;
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(duplicateImplementation)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: public-spi admission requires two independently authored implementation identities",
    ]);

    const caseAliasedConsumer = packageAdmission();
    caseAliasedConsumer.consumer_evidence[1].consumer_repository = "AGENT-TEAMS-AI/CONSUMER-ALPHA";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(caseAliasedConsumer)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: consumer_evidence[1].consumer_repository must be a canonical lowercase owner/repository identity",
    ]);

    const aliasedFoundation = packageAdmission();
    aliasedFoundation.consumer_evidence[0].consumer_repository =
      "Agent-Teams-AI/Extension-Foundation";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(aliasedFoundation)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: consumer_evidence[0].consumer_repository must be a canonical lowercase owner/repository identity",
    ]);

    for (const repository of [
      "agent-teams-ai/extension-foundation.git",
      "agent-teams-ai/extension-foundation.",
    ]) {
      const transportAlias = packageAdmission();
      transportAlias.consumer_evidence[0].consumer_repository = repository;
      await writeFixture(
        root,
        "architecture/package-admissions/module-dot-example.json",
        `${JSON.stringify(transportAlias)}\n`,
      );
      assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
        "module.example: consumer_evidence[0].consumer_repository must be a canonical lowercase owner/repository identity",
      ]);
    }

    const duplicateTransportAlias = packageAdmission();
    duplicateTransportAlias.consumer_evidence[1].consumer_repository =
      "agent-teams-ai/consumer-alpha.git";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(duplicateTransportAlias)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: consumer_evidence[1].consumer_repository must be a canonical lowercase owner/repository identity",
    ]);

    const externalAlias = packageAdmission();
    externalAlias.consumer_evidence[0].evidence_reference = `https://example.com/evidence/alpha.json#sha256=${"a".repeat(64)}`;
    externalAlias.consumer_evidence[1].evidence_reference = `https://EXAMPLE.com:443/evidence/./alpha.json#sha256=${"a".repeat(64)}`;
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(externalAlias)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: evidence must use distinct immutable references",
    ]);

    for (const location of [
      "docs/evidence/shared.json",
      "https://example.com/evidence/shared.json",
    ]) {
      const oneLocationDifferentDigests = packageAdmission();
      oneLocationDifferentDigests.consumer_evidence[0].evidence_reference = `${location}#sha256=${"a".repeat(64)}`;
      oneLocationDifferentDigests.consumer_evidence[1].evidence_reference = `${location}#sha256=${"b".repeat(64)}`;
      await writeFixture(
        root,
        "architecture/package-admissions/module-dot-example.json",
        `${JSON.stringify(oneLocationDifferentDigests)}\n`,
      );
      assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
        "module.example: evidence must use distinct immutable references",
      ]);
    }

    const mirroredEvidence = packageAdmission();
    mirroredEvidence.consumer_evidence[0].evidence_reference = `https://one.example/evidence.json#sha256=${"a".repeat(64)}`;
    mirroredEvidence.consumer_evidence[1].evidence_reference = `https://two.example/evidence.json#sha256=${"a".repeat(64)}`;
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(mirroredEvidence)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: evidence must use distinct immutable references",
    ]);

    for (const reference of [
      `docs/../../outside-alpha.json#sha256=${"a".repeat(64)}`,
      `docs/../outside-alpha.json#sha256=${"a".repeat(64)}`,
      `docs/evidence\\outside-alpha.json#sha256=${"a".repeat(64)}`,
      `docs/evidence/consumer-alpha.json#alias#sha256=${"a".repeat(64)}`,
      `docs/evidence/consumer-alpha.json\u0000#sha256=${"a".repeat(64)}`,
    ]) {
      const traversal = packageAdmission();
      traversal.consumer_evidence[0].evidence_reference = reference;
      await writeFixture(
        root,
        "architecture/package-admissions/module-dot-example.json",
        `${JSON.stringify(traversal)}\n`,
      );
      assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
        "module.example: consumer_evidence[0].evidence_reference must use a contained docs path or HTTPS URL with a sha256 fragment",
      ]);
    }

    const wrongDecision = packageAdmission();
    wrongDecision.extraction_decision = "ADR-0100";
    await writeFixture(
      root,
      "architecture/package-admissions/module-dot-example.json",
      `${JSON.stringify(wrongDecision)}\n`,
    );
    assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
      "module.example: admission.extraction_decision must equal the accepted owner_document",
    ]);

    for (const version of ["01.0.0", "1.0.0-01", "1.0.0-..", "1.0", "1.0.0\n", "1.0.0\r"]) {
      const invalidVersion = packageAdmission();
      invalidVersion.conformance_version = version;
      await writeFixture(
        root,
        "architecture/package-admissions/module-dot-example.json",
        `${JSON.stringify(invalidVersion)}\n`,
      );
      assert.deepEqual(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), [
        "module.example: admission.conformance_version must be an exact SemVer",
      ]);
    }

    for (const version of ["0.0.0", "1.2.3-alpha.1", "1.2.3+build.7", "1.2.3-rc.1+build.7"]) {
      assert.equal(CONFORMANCE_VERSION.test(version), true, version);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package admission rejects orphan manifests outside the catalog", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-orphan-admission-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(
      root,
      "architecture/package-admissions/orphan.json",
      `${JSON.stringify(packageAdmission())}\n`,
    );
    const policy = await loadPackagePolicy(root);
    assert.ok(
      policy.errors.includes(
        "architecture/package-admissions/orphan.json: orphan admission evidence is not declared by architecture/package-catalog.json",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("package admission rejects symbolic-link directories before reading evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-admission-directory-link-"));
  const outside = await mkdtemp(join(tmpdir(), "extension-topology-admission-directory-outside-"));
  try {
    await writeArchitecture(root);
    await writeFixture(outside, "orphan.json", `${JSON.stringify(packageAdmission())}\n`);
    await symlink(
      outside,
      join(root, "architecture/package-admissions"),
      process.platform === "win32" ? "junction" : "dir",
    );
    assert.deepEqual((await loadPackagePolicy(root)).errors, [
      "architecture/package-admissions: admission evidence directory must be a real directory, not a symbolic link",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("topology rejects tracked generated-directory escapes", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-tracked-ignore-"));
  try {
    await writeArchitecture(root);
    assert.deepEqual(
      await validatePackageTopology({
        root,
        resolveOwner: acceptedOwner,
        readTrackedPackagePaths: async () => ["packages/rogue/dist/package.json"],
      }),
      [
        "packages/rogue/dist/package.json: tracked files cannot hide inside ignored package directories",
      ],
    );
    assert.deepEqual(
      await validatePackageTopology({
        root,
        resolveOwner: acceptedOwner,
        readTrackedPackagePaths: async () => [{ mode: "120000", path: "packages/link" }],
      }),
      ["packages/link: tracked symbolic links are not allowed in governed packages"],
    );
    assert.deepEqual(
      await validatePackageTopology({
        root,
        resolveOwner: acceptedOwner,
        readTrackedPackagePaths: async () => [{ mode: "160000", path: "packages/vendor" }],
      }),
      ["packages/vendor: gitlinks and submodules are not allowed in governed packages"],
    );
    assert.deepEqual(
      await validatePackageTopology({
        root,
        resolveOwner: acceptedOwner,
        readTrackedPackagePaths: async () => {
          throw new Error("git unavailable");
        },
      }),
      ["packages: git unavailable"],
    );
    await mkdir(join(root, "outside"));
    await mkdir(join(root, "packages"), { recursive: true });
    await symlink(join(root, "outside"), join(root, "packages/dist"));
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner }))[0].includes(
        "symbolic links are not allowed in governed package topology: dist",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology rejects code outside src and unsafe export fallback arrays", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-envelope-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(root, "packages/example/tsconfig.json", `${packageTsconfig()}\n`);
    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const capability = true;\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    await writeFixture(
      root,
      "packages/example/scripts/escape.mjs",
      'import "node:child_process";\n',
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example/scripts/escape.mjs: file is outside the package source and approved envelope",
      ),
    );

    await rm(join(root, "packages/example/scripts"), { recursive: true, force: true });
    const manifest = JSON.parse(packageManifest());
    manifest.exports = { ".": ["./dist/index.js", "./src/escape.ts"] };
    await writeFixture(root, "packages/example/package.json", `${JSON.stringify(manifest)}\n`);
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: package exports must be explicit and target only dist/",
      ),
    );
    manifest.exports = { "./*": "./dist/*.js" };
    await writeFixture(root, "packages/example/package.json", `${JSON.stringify(manifest)}\n`);
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: package exports must be explicit and target only dist/",
      ),
    );

    manifest.exports = { ".": { types: "./dist/index.d.ts" } };
    await writeFixture(root, "packages/example/package.json", `${JSON.stringify(manifest)}\n`);
    const typesOnlyErrors = await validatePackageTopology({ root, resolveOwner: acceptedOwner });
    assert.ok(
      typesOnlyErrors.includes(
        "packages/example: package exports must be explicit and target only dist/",
      ),
    );
    assert.ok(
      typesOnlyErrors.includes(
        "packages/example: package exports differ from the reviewed Foundation materialization plan",
      ),
    );

    manifest.exports = {
      ".": {
        types: "./dist/features/example/capability.d.ts",
        import: "./dist/features/example/capability.js",
      },
    };
    await writeFixture(root, "packages/example/package.json", `${JSON.stringify(manifest)}\n`);
    const internalExportErrors = await validatePackageTopology({
      root,
      resolveOwner: acceptedOwner,
    });
    assert.ok(
      internalExportErrors.includes(
        "packages/example: package exports must be explicit and target only dist/",
      ),
    );
    assert.ok(
      internalExportErrors.includes(
        "packages/example: package exports differ from the reviewed Foundation materialization plan",
      ),
    );

    manifest.exports = { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } };
    manifest.scripts.build = 'node -e "process.exit(0)"';
    await writeFixture(root, "packages/example/package.json", `${JSON.stringify(manifest)}\n`);
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: package scripts differ from the reviewed Foundation materialization plan",
      ),
    );
    manifest.scripts.build = "tsc --project tsconfig.json --pretty false";
    manifest.scripts.prebuild = "node ./hidden-hook.mjs";
    await writeFixture(root, "packages/example/package.json", `${JSON.stringify(manifest)}\n`);
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: package scripts differ from the reviewed Foundation materialization plan",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology rejects placeholder implementations and undeclared feature identities", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-placeholder-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    await writeFixture(root, "packages/example/tsconfig.json", `${packageTsconfig()}\n`);
    await writeFeatureEntrypoint(root);
    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "const hidden = true;\nexport {};\n",
    );
    await writeFixture(
      root,
      "packages/example/test/features/example/capability.test.ts",
      featureAssertionTest(),
    );
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "packages/example: feature example entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    const wrongFeatureOwner = async (id) => ({
      ...(await acceptedOwner(id)),
      packageOwnership: [
        {
          packageId: "module.example",
          packageName: "@agent-teams/example",
          packagePath: "packages/example",
          semanticClassification: "ordinary-library",
          features: ["other"],
        },
      ],
    });
    const errors = await validatePackageTopology({ root, resolveOwner: wrongFeatureOwner });
    assert.ok(
      errors.includes(
        "packages/example/src/features/example/capability.ts: feature example is not declared by the package owner ADR",
      ),
    );
    assert.ok(
      errors.includes(
        "packages/example: feature other entrypoint must publicly reach a value-level runtime implementation",
      ),
    );

    await writeFixture(
      root,
      "packages/example/src/features/example/capability.ts",
      "export const example = true;\n",
    );
    await writeFixture(
      root,
      "packages/example/tsconfig.json",
      `${packageTsconfig({ declarationDir: "../escaped" })}\n`,
    );
    const outputEscapeErrors = await validatePackageTopology({ root, resolveOwner: acceptedOwner });
    assert.ok(
      outputEscapeErrors.includes(
        "packages/example/tsconfig.json: config differs from the reviewed Foundation materialization plan",
      ),
    );
    assert.ok(
      outputEscapeErrors.includes(
        "packages/example/tsconfig.json: effective compiler outputs must stay in governed package directories",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("topology resolves tsconfig inheritance and rejects compiler input escapes", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-tsconfig-"));
  try {
    await writeArchitecture(root);
    await writeFixture(
      root,
      "escape.json",
      '{"compilerOptions":{"paths":{"#/*":["outside/*"]}}}\n',
    );
    await writeFixture(
      root,
      "tsconfig.json",
      '{"extends":"./escape.json","files":[],"include":["outside/**/*.ts"]}\n',
    );
    const errors = await validatePackageTopology({ root, resolveOwner: acceptedOwner });
    assert.ok(
      errors.includes(
        "tsconfig.json: root config must exactly extend the pinned Stack preset without compiler inputs",
      ),
    );
    assert.ok(
      errors.includes(
        "tsconfig.json: compilerOptions.paths is prohibited until the shared source graph models it",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("compiler input containment fails closed across Windows volumes", () => {
  assert.equal(
    isFilesystemPathInside("C:\\package\\src\\feature.ts", "C:\\package\\src", win32),
    true,
  );
  assert.equal(isFilesystemPathInside("D:\\outside\\feature.ts", "C:\\package\\src", win32), false);
});

test("topology rejects nested package roots", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-overlap-"));
  try {
    const catalog = JSON.parse(packageCatalog());
    catalog.packages.push({
      id: "module.example-child",
      role: "foundation-component",
      path: "packages/example/internal",
      package_name: "@agent-teams/example-internal",
      owner_document: "ADR-0100",
    });
    await writeArchitecture(root, { catalog: JSON.stringify(catalog), packageBoundary: true });
    assert.ok(
      (await validatePackageTopology({ root, resolveOwner: acceptedOwner })).includes(
        "module.example-child: package path overlaps module.example",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Oxc source safety catches aliases and optional calls without scanning comments", () => {
  assert.deepEqual(
    analyzeSource("example.ts", '// require("documentation-only")\nexport const value = true;\n')
      .errors,
    [],
  );
  assert.deepEqual(analyzeSource("example.ts", "const load = eval;\nload('x');\n").errors, [
    "eval-based module loading",
  ]);
  assert.deepEqual(analyzeSource("example.ts", "eval?.('x');\n").errors, [
    "eval-based module loading",
  ]);
  assert.deepEqual(
    analyzeSource("example.ts", "const load = Function;\nload('return 1');\n").errors,
    ["Function-constructor module loading"],
  );
  assert.deepEqual(analyzeSource("example.ts", 'globalThis["eval"]("1");\n').errors, [
    "eval-based module loading",
    "computed runtime property access",
    "ambient globalThis runtime access",
  ]);
  assert.deepEqual(
    analyzeSource("example.ts", 'process["getBuiltinModule"]("node:fs");\n').errors,
    [
      "process.getBuiltinModule",
      "computed runtime property access",
      "ambient process runtime access",
    ],
  );
  assert.deepEqual(
    analyzeSource("example.ts", 'import { createRequire as load } from "node:module";\n').errors,
    ["createRequire-based module loading"],
  );
  assert.deepEqual(
    analyzeSource("example.ts", '(() => {})["constructor"]("return 1")();\n').errors,
    ["reflective Function-constructor access", "computed runtime property access"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      'const key = ["con", "structor"].join("");\nexport const load = (() => {})[key]("return 1");\n',
    ).errors,
    ["computed runtime property access"],
  );
  assert.deepEqual(
    analyzeSource("example.ts", 'Reflect.get(() => {}, "constructor")("return 1")();\n').errors,
    ["reflective runtime access"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      'Object.getOwnPropertyDescriptor(() => {}, "constructor").value("return 1")();\n',
    ).errors,
    ["reflective property-descriptor access"],
  );
  assert.deepEqual(
    analyzeSource("example.ts", "const { constructor: Constructor } = (() => {});\n").errors,
    ["reflective Function-constructor access"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      "const { prototype, __proto__: inherited, getOwnPropertyDescriptor: descriptor } = value;\n",
    ).errors,
    ["reflective prototype access", "reflective property-descriptor access"],
  );
  assert.deepEqual(analyzeSource("example.ts", "value.prototype;\nvalue.__proto__;\n").errors, [
    "reflective prototype access",
  ]);
  assert.deepEqual(analyzeSource("example.ts", "const { capability } = value;\n").errors, []);
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      "Object.getOwnPropertyDescriptors(Object.getPrototypeOf(() => undefined));\n",
    ).errors,
    ["reflective property-descriptor access", "reflective prototype access"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      'import type { X } from "./x.js";\nexport { type X } from "./x.js";\n',
    ).staticModuleDependencies,
    [],
  );
  assert.deepEqual(
    analyzeSource("example.ts", 'export {} from "./hidden.js";\n').staticModuleDependencies,
    [],
  );
  assert.equal(
    analyzeSource("example.test.ts", 'import { before } from "node:test";\nbefore(() => {});\n')
      .hasTestRegistration,
    false,
  );
  assert.equal(
    analyzeSource(
      "example.test.ts",
      'import test from "node:test";\nfunction register() { test("hidden", () => {}); }\n',
    ).hasTestRegistration,
    false,
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", () => { assert.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import { strict as verify } from "node:assert";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("strict namespace alias", () => { verify.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import { strict } from "node:assert";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("strict namespace", () => { strict.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import { default as verify } from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("named default namespace", () => { verify.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  for (const [assertionImport, assertionCall] of [
    ['import type verify from "node:assert/strict";', "verify.equal(capability, true)"],
    ['import type * as verify from "node:assert/strict";', "verify.equal(capability, true)"],
    [
      'import type { default as verify } from "node:assert/strict";',
      "verify.equal(capability, true)",
    ],
    ['import type { strict as verify } from "node:assert";', "verify.equal(capability, true)"],
    ['import type { equal as verify } from "node:assert";', "verify(capability, true)"],
  ]) {
    assert.deepEqual(
      analyzeSource(
        "example.test.ts",
        `${assertionImport}\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("type-only assertion", () => { ${assertionCall}; });\n`,
      ).observedRuntimeImportSources,
      [],
    );
  }
  const typeOnlyTest = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport type test from "node:test";\nimport { capability } from "./index.js";\ntest("type-only test", () => { assert.equal(capability, true); });\n',
  );
  assert.equal(typeOnlyTest.hasTestRegistration, false);
  assert.deepEqual(typeOnlyTest.observedRuntimeImportSources, []);
  const specifierTypeOnlyTest = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport { type test as register } from "node:test";\nimport { capability } from "./index.js";\nregister("type-only test", () => { assert.equal(capability, true); });\n',
  );
  assert.equal(specifierTypeOnlyTest.hasTestRegistration, false);
  assert.deepEqual(specifierTypeOnlyTest.observedRuntimeImportSources, []);
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("property names", () => { assert.deepEqual({ capability: 1 }, { capability: 1 }); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("message only", () => { assert.equal(true, true, capability); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { meta } from "./index.js";\ntest("meta property", () => { assert.ok(import.meta); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("assignment target", () => { assert.ok(capability = true); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("logical assignment", () => { assert.ok(({ ready: true }.ready ||= capability())); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("spread message", () => { assert.ok(...[true, capability]); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("shorthand reads", () => { assert.deepEqual({ capability }, { capability }); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("computed reads", () => { assert.deepEqual({ [capability]: 1 }, { [capability]: 1 }); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("short-circuited optional call", () => { assert.equal(undefined?.(capability), undefined); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("optional call base", () => { assert.equal(capability?.(), true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("pre-chain call argument", () => { assert.equal(Boolean(Object(capability)?.valueOf()), true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport * as feature from "./index.js";\ntest("capability", () => { assert.ok(() => feature.capability); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", () => { if (false) assert.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", () => { assert.ok(false ? capability : true); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", () => { const assert = { equal() {} }; const capability = true; assert.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("named callback shadow", function capability() { assert.equal(capability, capability); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  const mutatedAssertion = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\nObject.assign(assert, { equal() {} });\ntest("mutated assertion", () => { assert.equal(capability, true); });\n',
  );
  assert.deepEqual(mutatedAssertion.observedRuntimeImportSources, []);
  assert.ok(mutatedAssertion.errors.includes("assertion namespace escape or mutation"));
  const escapedAssertion = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\nconst escaped = assert;\nescaped.equal = () => {};\ntest("escaped assertion", () => { assert.equal(capability, true); });\n',
  );
  assert.deepEqual(escapedAssertion.observedRuntimeImportSources, []);
  assert.ok(escapedAssertion.errors.includes("assertion namespace escape or mutation"));
  const namedDefaultMutation = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport { default as poison } from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\npoison.equal = () => {};\ntest("named default mutation", () => { assert.equal(capability, true); });\n',
  );
  assert.deepEqual(namedDefaultMutation.observedRuntimeImportSources, []);
  assert.ok(namedDefaultMutation.errors.includes("assertion namespace escape or mutation"));
  assert.ok(
    analyzeSource(
      "assert-helper.ts",
      'export { default as poison } from "node:assert/strict";\n',
    ).errors.includes("assertion namespace re-export"),
  );
  assert.ok(
    analyzeSource(
      "assert-helper.ts",
      'export { strict as poison } from "node:assert";\n',
    ).errors.includes("assertion namespace re-export"),
  );
  assert.ok(
    analyzeSource("assert-helper.ts", 'export * from "node:assert/strict";\n').errors.includes(
      "assertion namespace re-export",
    ),
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", () => { assert.equal(capability, true); });\n',
    ).observedRuntimeImportSources,
    ["./index.js"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import assert from "node:assert/strict";\nimport test from "node:test";\nimport * as feature from "./index.js";\ntest("capability", () => { assert.ok(class { method() { return feature.capability; } }); });\n',
    ).observedRuntimeImportSources,
    [],
  );
  assert.deepEqual(
    analyzeSource(
      "example.test.ts",
      'import test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", () => { void capability; });\n',
    ).observedRuntimeImportSources,
    [],
  );
  const skippedEvidence = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", { skip: true }, () => { assert.equal(capability, true); });\n',
  );
  assert.equal(skippedEvidence.hasTestRegistration, false);
  assert.deepEqual(skippedEvidence.observedRuntimeImportSources, []);
  const trailingSkippedEvidence = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest(() => { assert.equal(capability, true); }, { skip: true });\n',
  );
  assert.equal(trailingSkippedEvidence.hasTestRegistration, false);
  assert.deepEqual(trailingSkippedEvidence.observedRuntimeImportSources, []);
  const generatorEvidence = analyzeSource(
    "example.test.ts",
    'import assert from "node:assert/strict";\nimport test from "node:test";\nimport { capability } from "./index.js";\ntest("capability", function* () { assert.equal(capability, true); });\n',
  );
  assert.equal(generatorEvidence.hasTestRegistration, false);
  assert.deepEqual(generatorEvidence.observedRuntimeImportSources, []);
  assert.equal(
    analyzeSource("example.ts", "export function placeholder() {}\n").hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource("example.ts", "export function placeholder() { ; }\n").hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource("example.ts", 'export function placeholder() { "use strict"; }\n')
      .hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource("example.ts", "export const placeholder = () => {};\n").hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource(
      "example.ts",
      "const placeholder = function () {};\nexport default placeholder;\n",
    ).hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource("example.ts", "export const placeholder = (() => {}) satisfies () => void;\n")
      .hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource("example.ts", "export const capability = () => true;\n").hasRuntimeImplementation,
    true,
  );
  assert.deepEqual(
    analyzeSource("example.ts", "export default () => true;\n").exportedRuntimeImplementationNames,
    ["default"],
  );
  assert.equal(
    analyzeSource("example.ts", "export const [placeholder] = [() => {}];\n")
      .hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource(
      "example.ts",
      "const capability = function () { return true; };\nexport default capability;\n",
    ).hasRuntimeImplementation,
    true,
  );
  assert.equal(
    analyzeSource("example.ts", "const hidden = true;\nexport {};\n").hasRuntimeImplementation,
    false,
  );
  assert.equal(
    analyzeSource("example.ts", "const capability = true;\nexport default capability;\n")
      .hasRuntimeImplementation,
    true,
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      "export default function capability() { return true; }\nexport { capability };\n",
    ).exportedRuntimeImplementationNames.sort(),
    ["capability", "default"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      "export default class Capability { run() { return true; } }\nexport { Capability };\n",
    ).exportedRuntimeImplementationNames.sort(),
    ["Capability", "default"],
  );
  assert.deepEqual(
    analyzeSource(
      "example.ts",
      'const { ["constructor"]: Constructor } = (() => undefined);\nexport const escape = Constructor("return 1")();\n',
    ).errors,
    ["reflective Function-constructor access", "computed runtime property access"],
  );
});

test("built export evidence requires regular artifacts after the governed build", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-artifacts-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    await writeFixture(root, "packages/example/package.json", `${packageManifest()}\n`);
    assert.deepEqual(await validateBuiltPackageArtifacts({ root }), [
      "packages/example: built export target is missing: ./dist/index.d.ts (ENOENT)",
      "packages/example: built export target is missing: ./dist/index.js (ENOENT)",
    ]);
    await writeFixture(root, "packages/example/dist/index.d.ts", "export {};\n");
    await writeFixture(root, "packages/example/dist/index.js", "export {};\n");
    assert.ok(
      (await validateBuiltPackageArtifacts({ root }))[0].includes("root runtime export is empty"),
    );
    await writeFixture(
      root,
      "packages/example/dist/index.d.ts",
      "export declare const capability: boolean;\n",
    );
    await writeFixture(root, "packages/example/dist/index.js", "export const capability = true;\n");
    assert.deepEqual(await validateBuiltPackageArtifacts({ root }), []);
    const traversingManifest = JSON.parse(packageManifest());
    traversingManifest.exports["."].import = "./dist/../src/index.ts";
    await writeFixture(
      root,
      "packages/example/package.json",
      `${JSON.stringify(traversingManifest)}\n`,
    );
    await writeFixture(root, "packages/example/src/index.ts", "export const capability = true;\n");
    assert.ok(
      (await validateBuiltPackageArtifacts({ root })).includes(
        "packages/example: package exports must be the canonical root import and types targets",
      ),
    );
    const stringExportManifest = JSON.parse(packageManifest());
    stringExportManifest.exports = { ".": "./dist/index.js" };
    await writeFixture(
      root,
      "packages/example/package.json",
      `${JSON.stringify(stringExportManifest)}\n`,
    );
    assert.ok(
      (await validateBuiltPackageArtifacts({ root })).includes(
        "packages/example: package exports must be the canonical root import and types targets",
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const probe = {
  id: "module.probe",
  role: "foundation-component",
  path: "packages/probe",
  package_name: "@agent-teams/probe",
  owner_document: "ADR-0099",
};
const probeOwner = (status = "accepted") => ({
  id: "ADR-0099",
  type: "adr",
  status,
  supersededBy: [],
  packageOwnership: [{ packageId: probe.id, packageName: probe.package_name, packagePath: probe.path,
    semanticClassification: "ordinary-library" }],
});
const probeFeatureId = (feature) => `package.${probe.id}.feature.${feature}`;
const closed = () => ({ boundaries: [], packages: [], builtins: [], runtimeReferences: [] });

/** Builds one platform probe package on disk and returns its topology errors. */
async function checkPlatformProbe({ policy, released = false, privacy = true, owner = probeOwner(),
  features = ["alpha"], folders = features, exports, files = {}, boundaries: extra = [], edit } = {}) {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-platform-"));
  try {
    await writeArchitecture(root, {
      catalog: JSON.stringify({ version: 1, packages: [probe] }),
      policy: policy ?? { [probe.id]: { policy: "platform", released, features } },
    });
    const manifest = JSON.parse(packageManifest());
    manifest.name = probe.package_name;
    manifest.repository.directory = probe.path;
    if (privacy) manifest.private = true;
    manifest.exports = exports ?? manifest.exports;
    delete manifest.scripts;
    const sources = {
      "src/index.ts": "export type Probe = string;\n",
      ...Object.fromEntries(folders.map((feature) => [`src/features/${feature}/index.ts`, "export type Item = string;\n"])),
      ...files,
    };
    for (const [path, contents] of Object.entries(sources)) await writeFixture(root, `${probe.path}/${path}`, contents);
    await writeFixture(root, `${probe.path}/package.json`, JSON.stringify(manifest));
    await writeFixture(root, `${probe.path}/tsconfig.json`, packageTsconfig());
    const boundaries = [
      { id: `package.${probe.id}`, dependencyMode: "runtime",
        roots: [`${probe.path}/src/index.ts`], entrypoints: [`${probe.path}/src/index.ts`], allow: closed() },
      ...features.map((feature) => ({ id: probeFeatureId(feature), dependencyMode: "runtime",
        roots: [`${probe.path}/src/features/${feature}`],
        entrypoints: [`${probe.path}/src/features/${feature}/index.ts`], allow: closed() })),
      ...extra,
    ];
    edit?.(boundaries);
    await writeFixture(root, "architecture/foundation/source-dependencies.yaml", JSON.stringify({
      schemaVersion: 1,
      workspace: { kind: "pnpm", manifest: "pnpm-workspace.yaml" },
      governedRoots: [`${probe.path}/src`, `${probe.path}/test`],
      boundaries,
    }));
    return await validatePackageTopology({
      root,
      resolveOwner: async () => owner,
      loadMaterializationPlan: async () => assert.fail("platform packages have no materialization plan"),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const rejects = (errors, pattern) => assert.ok(errors.some((error) => pattern.test(error)), errors.join("\n") || "no errors");

test("platform package needs only an accepted ADR, catalog lines and boundaries", async () => {
  assert.deepEqual(await checkPlatformProbe(), []);
});

test("platform package is rejected without one accepted owner ADR", async () => {
  rejects(await checkPlatformProbe({ owner: undefined }), /module\.probe/u);
  rejects(await checkPlatformProbe({ owner: probeOwner("proposed") }), /module\.probe/u);
});

test("release flag and private manifest key must agree", async () => {
  rejects(await checkPlatformProbe({ privacy: false }), /private/u);
  rejects(await checkPlatformProbe({ released: true }), /private/u);
});

test("platform feature folders and catalog features match both ways", async () => {
  rejects(await checkPlatformProbe({ files: { "src/features/x/index.ts": "export type X = 1;\n" } }), /feature x /u);
  rejects(await checkPlatformProbe({ features: ["alpha", "beta"], folders: ["alpha"] }), /beta/u);
});

test("platform package may publish several dist exports and no source export", async () => {
  const target = (name) => ({ types: `./dist/${name}.d.ts`, import: `./dist/${name}.js` });
  assert.deepEqual(await checkPlatformProbe({ exports: { ".": target("index"), "./run": target("run") } }), []);
  rejects(await checkPlatformProbe({ exports: { ".": { types: "./dist/index.d.ts", import: "./src/index.ts" } } }), /exports/u);
});

test("library package still rejects a second export", async () => {
  const root = await mkdtemp(join(tmpdir(), "extension-topology-library-exports-"));
  try {
    await writeArchitecture(root, { catalog: packageCatalog(), packageBoundary: true });
    const manifest = JSON.parse(packageManifest());
    manifest.exports["./run"] = manifest.exports["."];
    await writeFixture(root, "packages/example/package.json", JSON.stringify(manifest));
    await writeFixture(root, "packages/example/tsconfig.json", packageTsconfig());
    await writeFeatureEntrypoint(root);
    rejects(await validatePackageTopology({ root, resolveOwner: acceptedOwner }), /package exports must be explicit/u);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("platform package rejects source outside its allowed paths", async () => {
  rejects(await checkPlatformProbe({ files: { "src/lib/a.ts": "export type A = 1;\n" } }), /src\/lib\/a\.ts/u);
});

test("package policy catalog is closed and matches the package catalog", async () => {
  const line = { policy: "platform", released: false, features: ["alpha"] };
  for (const policy of [
    {},
    { [probe.id]: line, "module.other": line },
    { [probe.id]: { ...line, extra: true } },
    { [probe.id]: { policy: "platform", released: false } },
    { [probe.id]: { ...line, policy: "other" } },
    { [probe.id]: { ...line, released: "no" } },
    { [probe.id]: { ...line, features: [] } },
    { [probe.id]: { ...line, features: ["alpha", "alpha"] } },
  ]) {
    rejects(await checkPlatformProbe({ policy }), /package-policy-catalog|module\.probe|module\.other/u);
  }
});

test("platform source analysis covers only src", async () => {
  assert.deepEqual(await checkPlatformProbe({
    files: { "test/chain/plugin.ts": 'export type Plugin = typeof import("./x.ts");\nexport const load = () => import("./x.ts");\n' },
  }), []);
});

test("platform boundaries allow cross-feature, composition, test and test-support edges", async () => {
  const source = `${probe.path}/src`;
  const feature = (name) => `${source}/features/${name}`;
  const errors = await checkPlatformProbe({
    features: ["a", "b"],
    files: {
      "src/features/a/index.ts": 'import type { X } from "../b/contracts/x.ts";\nexport type Item = X;\n',
      "src/features/b/contracts/x.ts": "export type X = string;\n",
      "src/features/b/domain/y.ts": "export const y = 1;\n",
      "src/features/b/composition/b.group.ts": "export const group = 1;\n",
      "src/composition/a.root.ts": 'import { group } from "../features/b/composition/b.group.ts";\nexport const root = group;\n',
      "test/features/b/y.test.ts": 'import { y } from "../../../src/features/b/domain/y.ts";\ny;\n',
      "test/bindings/a.ts": "export const bindings = [];\n",
    },
    boundaries: [
      { id: `package.${probe.id}.composition`, dependencyMode: "runtime", roots: [`${source}/composition`],
        entrypoints: [`${source}/composition/a.root.ts`], allow: closed() },
      { id: `package.${probe.id}.test-support`, dependencyMode: "development", roots: [`${probe.path}/test/bindings`],
        entrypoints: [`${probe.path}/test/bindings/a.ts`], allow: closed() },
      { id: `${probeFeatureId("b")}.test`, dependencyMode: "development", roots: [`${probe.path}/test/features/b`],
        entrypoints: [], allow: { ...closed(), boundaries: [probeFeatureId("b"), probeFeatureId("a"),
          `package.${probe.id}.composition`, `package.${probe.id}.test-support`] } },
    ],
    edit: (boundaries) => {
      const [first, second] = ["a", "b"].map((name) => boundaries.find((item) => item.id === probeFeatureId(name)));
      first.allow.boundaries.push(probeFeatureId("b"));
      second.entrypoints.push(`${feature("b")}/contracts/x.ts`, `${feature("b")}/domain/y.ts`,
        `${feature("b")}/composition/b.group.ts`);
    },
  });
  assert.deepEqual(errors, []);
});

test("platform boundaries reject folders, foreign files and foreign edges", async () => {
  for (const change of [
    (feature) => feature.entrypoints.push(`${probe.path}/src/features/alpha`),
    (feature) => feature.entrypoints.push(`${probe.path}/src/index.ts`),
    (feature) => feature.entrypoints.splice(0),
    (feature) => feature.allow.boundaries.push("repository.tooling"),
    (feature) => { feature.roots = [`${probe.path}/src/features/alpha/index.ts`]; },
  ]) {
    rejects(await checkPlatformProbe({
      edit: (boundaries) => change(boundaries.find((item) => item.id === probeFeatureId("alpha"))),
    }), /requires runtime boundary/u);
  }
});
