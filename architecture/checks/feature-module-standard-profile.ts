import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { checkFeatureModuleOnDisk, formatNodeReport } from "@agent-teams/feature-module-standard/node";
import { parse as parseYaml } from "yaml";

import { parseStrictJson } from "./strict-json.mjs";

export const PROFILE_PATH = "architecture/feature-module-standard-profile.json";
export const PROFILE_DOCUMENT = "docs/architecture/feature-module-standard-profile.md";

// Reviewed authority identity, not a second copy of the standard. Updates require
// an explicit upstream delta review together with this consumer's profile.
const STANDARD = {
  id: "agent-teams.feature-module-standard",
  version: "v1.1",
  repository: "agent-teams-ai/.github",
  revision: "f5653f5630057524a4ee44e50c16e138442a9b42",
  path: "docs/architecture/feature-module-standard/v1.1.md",
  gitBlob: "bd949a9a670862fea851a7791fce772fdef3b4fc",
  sha256: "cfa088ef7396139554fe5e3bcc839271b23299c6b60c569a3a7f1cd7c9f0bc6c",
};
const SCOPE = {
  productionRoots: ["packages"],
  moduleRoots: ["packages/*"],
  applicationRoots: [],
  excludedRoots: ["architecture", "docs", "tests", "fixtures"],
};
const MAPPING = {
  sourceRoot: "src",
  featureRoot: "src/features/<feature>",
  moduleComposition: "src/index.ts",
  publicEntrypoint: "src/index.ts",
  testRoot: "test/features/<feature>",
};
const AUTHORITIES = [
  "docs/architecture/overview.md",
  "docs/decisions/0015-authorize-get-modular-semantic-extraction.md",
  "docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md",
  "docs/decisions/0017-private-catalog-and-artifact-planner-packages.md",
  "docs/open-decisions/OD-003-module-runtime-and-public-spi-choices.md",
];
const LOCAL_EXTENSIONS = {
  language: "typescript",
  packaging: "closed-package-catalog-with-owned-features",
  transport: "none-adopted",
  composition: "static-library-module-entrypoint",
  applicationComposition: "not-applicable",
};
// Explicitly curated leaves, also exported by their feature facades.
const PUBLIC_SURFACES = [
  {
    "featureRoot": "packages/host/src/features/actions",
    "paths": ["packages/host/src/features/actions/collection.ts"]
  },
  {
    "featureRoot": "packages/core/src/features/manifest",
    "paths": [
      "packages/core/src/features/manifest/canonical-json.ts"
    ]
  },
  {
    "featureRoot": "packages/core/src/features/ui",
    "paths": [
      "packages/core/src/features/ui/typed-edit.ts"
    ]
  }
];
const ENFORCEMENT = {
  profile: "architecture:feature-module-profile",
  profileTests: "architecture:feature-module-profile:test",
  topology: "architecture:topology:check",
  dependencies: "architecture:source-dependencies:check",
  productionSources: "architecture:package-source:test",
};
const OBLIGATIONS = [
  "valid-feature-per-adopted-role",
  "role-specific-layer-direction",
  "cross-feature-deep-import-rejection",
  "undeclared-edge-and-cycle-rejection",
  "empty-layer-rejection",
  "owned-module-exception-rejection",
];
const LEAVES = {
  "architecture:feature-module-profile":
    "node architecture/checks/feature-module-standard-profile.ts",
  "architecture:feature-module-profile:test":
    "node --test tests/feature-module-standard-profile.test.ts",
  "architecture:topology:check": "node architecture/checks/package-topology.mjs",
  "architecture:package-source:test": "node --test tests/packaged-feature-boundaries.test.ts",
  "architecture:source-dependencies:check":
    "agent-teams-foundation check architecture.source-dependencies",
  // Bind the complete selected entry list: the installed runner protects identities
  // only in selected files, so dropping a file must fail this consumer gate.
  "evidence:custody:test":
    "agent-teams-node-test --contract architecture/foundation/required-node-tests.json -- tests/evidence-custody.test.mjs",
};

export const TITLE_PROFILE_PATH = "architecture/title-test-consumer-profile.json";
// The exact reviewed TEST slice is intentionally independent of production FMS adoption.
const TITLE_PROFILE = {
  "schemaVersion": 1,
  "classification": "TEST-only",
  "owner": "architecture",
  "standard": {
    "repository": "agent-teams-ai/get-modular",
    "revision": "1f16208af765a163af63b6076f3e923ed4aae30e",
    "path": "docs/architecture/common-assembly.md",
    "anchor": "consumer-module-standard",
    "sha256": "71911b822e9de8ec3124bf53151429a84e48b39f999bcf390bbc75e898ae6f2f"
  },
  "evidence": {
    "path": "docs/research/evidence/cms-review-1f16208.tar.gz",
    "sha256": "31d543ab033be386ee47394d3831b8c7ab1a063cbbd10a43a046fc80d2f7c348"
  },
  "profileDocument": "docs/architecture/feature-module-standard-profile.md",
  "profiles": [
    "test/wasm-title-external",
    "test/wasm-title-with-builtin",
    "test/wasm-title-builtin",
    "test/provider-removal-required",
    "test/provider-removal-optional-present",
    "test/provider-removal-optional-absent",
    "test/provider-removal-neighbor"
  ],
  "scope": {
    "composition": "fixtures/composed-review-consumer/chain-wasm-composition.ts",
    "conformance": "fixtures/composed-review-consumer/chain-wasm-conformance.ts",
    "test": "fixtures/composed-review-consumer/qualification/title-cms.test.ts",
    "providerRemovalComposition": "fixtures/composed-review-consumer/qualification/title-provider-removal-composition.ts",
    "providerRemovalConformance": "fixtures/composed-review-consumer/qualification/title-provider-removal-conformance.ts",
    "providerRemovalHost": "fixtures/composed-review-consumer/qualification/title-provider-removal.ts"
  },
  "layout": "flat-TEST-composition-and-test-mapping-no-production-exemption",
  "runtimeQualification": "separate-native-artifact-packed-campaign",
  "cohort": {
    "@get-modular/core": "0.10.1",
    "@get-modular/assembly": "0.10.1",
    "@get-modular/conformance": "0.7.2",
    "@get-modular/resources": "0.3.2"
  },
  "enforcement": "qualification:title-cms:check",
  "enforcementConfiguration": {
    "path": "tsconfig.title-cms.json",
    "sha256": "0eb8ccf4d142bf172b935d251fb7e3328fa61773ba0dd624a3b581db34818b99"
  }
};
export const TITLE_CMS_COMMAND = "tsc --project tsconfig.title-cms.json && node --test .cache/title-cms/fixtures/composed-review-consumer/qualification/title-cms.test.js";

const CATALOG_PATH = "architecture/package-catalog.json";
const POLICY_CATALOG_PATH = "architecture/package-policy-catalog.json";

interface ProfileInput {
  readonly profile: unknown;
  readonly manifest: unknown;
  readonly catalog: unknown;
  readonly policyCatalog: unknown;
  readonly document: string;
  readonly index: string;
  readonly navigation: string;
  readonly sourcePolicy: unknown;
  readonly workflow: unknown;
}

function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FMS profile: ${message}`);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function object(value: unknown, name: string): Record<string, unknown> {
  requireCondition(isObject(value), `${name} must be an object`);
  return value;
}

function list(value: unknown, name: string): readonly unknown[] {
  requireCondition(Array.isArray(value), `${name} must be an array`);
  return value;
}

function requireEqual(actual: unknown, expected: unknown, name: string): void {
  requireCondition(isDeepStrictEqual(actual, expected), `${name} differs from reviewed adoption`);
}

function requireChain(script: unknown, required: readonly string[], name: string): void {
  // These fail-fast commands must actually execute; echo, fallbacks and substrings do not count.
  requireCondition(typeof script === "string", `${name} is missing`);
  const commands = script.split("&&").map(command => command.trim());
  requireCondition(commands.every(command =>
    /^(?:pnpm [a-z][\w:-]*|node --import="data:text\/javascript,process\.env\.PACKAGE_POLICY_TEST_MODE='(?:fast|full)'" --test --test-concurrency=1 (?:tests\/[\w.-]+\.test\.(?:mjs|ts) ?)+)$/u.test(command)),
  `${name} must be an explicit fail-fast command chain`);
  requireCondition(required.every(command => commands.includes(`pnpm ${command}`)), `${name} omits a required command`);
}

interface PlatformModule {
  readonly package: string;
  readonly features: readonly string[];
}

// One actual composed TEST fixture. Assertions, values and clocks remain in test/root.
const TEST_COMPOSITIONS = ["packages/host/test/composition/version-application/graph.ts"];

const ROLE_DIRECTORIES = ["contracts", "domain", "application", "adapters", "composition", "testing"] as const;

const entries = async (path: string) => readdir(path, { withFileTypes: true }).catch((error: unknown) => {
  if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
  throw error;
});

const sourceFiles = async (root: string, directory: string): Promise<readonly string[]> =>
  (await entries(join(root, directory))).filter(entry => entry.isFile() && /\.tsx?$/u.test(entry.name))
    .map(entry => `${directory}/${entry.name}`);

async function featureLayout(root: string, directory: string, feature: string) {
  const names = (await entries(join(root, directory))).filter(entry => entry.isDirectory()).map(entry => entry.name);
  const layered = ROLE_DIRECTORIES.filter(role => names.includes(role));
  const index = (await sourceFiles(root, directory)).filter(path => path.endsWith("/index.ts"));
  const contract = `${directory}/composition/${feature}.contracts.ts`;
  return {
    // A flat feature holds only published types and descriptions, so it is one contracts role.
    roleRoots: layered.length === 0
      ? [{ root: directory, role: "contracts" as const }]
      : layered.map(role => ({ root: `${directory}/${role}`, role })),
    mappedFiles: layered.length === 0 ? [] : index,
    public: [...index, ...await sourceFiles(root, `${directory}/contracts`),
      ...PUBLIC_SURFACES.filter(surface => surface.featureRoot === directory).flatMap(surface => surface.paths)],
    testing: await sourceFiles(root, `${directory}/testing`),
    compositionSurface: (await sourceFiles(root, `${directory}/composition`))
      .filter(path => /\.(?:group|module|declaration)\.ts$/u.test(path)),
    compositionContract: (await sourceFiles(root, `${directory}/composition`)).filter(path => path === contract),
  };
}

async function checkPlatformModule(root: string, module: PlatformModule): Promise<readonly string[]> {
  const features = module.features.map(name => ({ name, directory: `${module.package}/src/features/${name}` }));
  const layouts = await Promise.all(features.map(({ name, directory }) => featureLayout(root, directory, name)));
  const testsRoot = `${module.package}/test/features`;
  const tested = (await entries(join(root, testsRoot))).map(entry => entry.name);
  const testComposition = TEST_COMPOSITIONS.filter(path => path.startsWith(`${module.package}/`));
  await Promise.all(testComposition.map(path => readFile(join(root, path), "utf8")));
  const compositionRoot = `${module.package}/src/composition`;
  const sourceComposition = await sourceFiles(root, compositionRoot);
  const composition = [...sourceComposition, ...testComposition];
  const report = await checkFeatureModuleOnDisk({
    consumerRoot: root,
    sourceRoots: [...features.map(feature => feature.directory),
      ...(sourceComposition.length === 0 ? [] : [compositionRoot]), ...testComposition.map(path => posix.dirname(path))],
    testRoots: features.filter(feature => tested.includes(feature.name)).map(feature => `${testsRoot}/${feature.name}`),
    testFeaturesRoot: testsRoot,
    structure: { featureRoots: features.map(feature => feature.directory), roleRoots: layouts.flatMap(layout => layout.roleRoots) },
    mappedFiles: layouts.flatMap(layout => layout.mappedFiles),
    surfaces: { public: layouts.flatMap(layout => layout.public), testing: layouts.flatMap(layout => layout.testing), compositionSurface: layouts.flatMap(layout => layout.compositionSurface), compositionContract: layouts.flatMap(layout => layout.compositionContract) },
    moduleComposition: composition,
  });
  return report.ok ? [] : formatNodeReport(report).split("\n").filter(line => line !== "");
}

/** Runs the Feature Module Standard v1.1 checker over the features of every platform package. */
export async function checkPlatformModules(root: string, modules: unknown): Promise<readonly string[]> {
  const errors: string[] = [];
  for (const value of list(modules, "platform modules")) {
    const { package: path, features } = object(value, "platform module");
    requireCondition(typeof path === "string", "platform module needs a package path");
    errors.push(...await checkPlatformModule(root, { package: path, features: list(features, "features").map(String) }));
  }
  return errors;
}

interface AdoptedPackage {
  readonly id: string;
  readonly path: string;
  readonly features: readonly string[];
}

function adoptedPackages(catalog: unknown, policyCatalog: unknown): readonly AdoptedPackage[] {
  const lines = object(object(policyCatalog, "package policy catalog").packages, "package policy lines");
  return list(object(catalog, "package catalog").packages, "catalog packages").map(value => {
    const { id, path } = object(value, "catalog package");
    requireCondition(typeof id === "string" && typeof path === "string", "catalog package needs an id and a path");
    const features = list(object(lines[id], `${id} policy line`).features, `${id} features`);
    return { id, path, features: features.map(String) };
  });
}

// `contributions` stays on the v1 roles until its replacement lands.
const V1_FEATURES: readonly string[] = ["contributions"];

function platformModules(catalog: unknown, policyCatalog: unknown): readonly PlatformModule[] {
  const lines = object(object(policyCatalog, "package policy catalog").packages, "package policy lines");
  return adoptedPackages(catalog, policyCatalog)
    .filter(entry => object(lines[entry.id], `${entry.id} policy line`).policy === "platform")
    .map(entry => ({ package: entry.path, features: entry.features.filter(feature => !V1_FEATURES.includes(feature)) }));
}

function governedProduction(sourcePolicy: Record<string, unknown>, packages: readonly AdoptedPackage[]): void {
  const boundaries = list(sourcePolicy.boundaries, "source boundaries").map(value => object(value, "source boundary"));
  const roots = list(sourcePolicy.governedRoots, "governed roots");
  const packageRoots = list(sourcePolicy.packageRoots, "package roots");
  for (const entry of packages) {
    requireCondition(packageRoots.includes(entry.path), `${entry.path} must remain a classified package`);
    for (const root of [`${entry.path}/src`, `${entry.path}/test`]) {
      requireCondition(roots.includes(root), `${root} must remain governed`);
    }
    for (const id of [`package.${entry.id}`, ...entry.features.map(feature => `package.${entry.id}.feature.${feature}`)]) {
      requireCondition(boundaries.filter(boundary => boundary.id === id).length === 1, `${id} must have one production boundary`);
    }
  }
  // Technical orchestration lives outside both pure policies. These are concrete
  // inward dependency rules, not a requirement for ceremonial layers everywhere.
  for (const id of ["package.extension.core.feature.contributions", "package.extension.node-artifact.feature.verified-artifact.kernel", "package.extension.catalog.feature.catalog-resolution"]) {
    const boundary = boundaries.find(candidate => candidate.id === id);
    requireCondition(boundary !== undefined, `${id} must have a pure policy boundary`);
    const allowed = object(boundary.allow, `${id} allowance`);
    requireEqual(allowed, { boundaries: [], builtins: [], packages: [], runtimeReferences: [] }, `${id} pure policy dependencies`);
  }
  const buildRoot = "packages/artifact-planner/tooling";
  requireCondition(roots.includes(buildRoot), `${buildRoot} must remain governed`);
  const build = boundaries.filter(boundary => boundary.id === "repository.artifact-planner-build");
  requireCondition(build.length === 1 && build[0]?.dependencyMode === "development" &&
    isDeepStrictEqual(build[0]?.roots, [buildRoot]) && isDeepStrictEqual(build[0]?.entrypoints, [`${buildRoot}/build.ts`]),
  "artifact planner build must remain one governed development boundary");
}

export function validateFeatureModuleProfile(input: ProfileInput): void {
  const { document, index, navigation } = input;
  const profile = object(input.profile, "profile");
  const manifest = object(input.manifest, "manifest");
  const scripts = object(manifest.scripts, "scripts");
  const sourcePolicy = object(input.sourcePolicy, "source policy");
  requireEqual(Object.keys(profile).sort(), ["schemaVersion", "standard", "owner", "status", "profileDocument", "scope", "mapping", "localExtensions", "authorities", "deviations", "conformance", "enforcement", "platformModules", "productionEvidence", "publicSurfaces"].sort(), "profile fields");
  requireEqual(profile.schemaVersion, 1, "schema version");
  requireEqual(profile.standard, STANDARD, "standard identity");
  requireEqual(profile.owner, "architecture", "owner");
  requireEqual(profile.status, "provisional-packages", "status");
  requireEqual(profile.profileDocument, PROFILE_DOCUMENT, "document path");
  requireEqual(profile.scope, SCOPE, "scope");
  requireEqual(profile.mapping, MAPPING, "mapping");
  requireEqual(profile.localExtensions, LOCAL_EXTENSIONS, "local extensions");
  requireEqual(profile.authorities, AUTHORITIES, "authorities");
  requireEqual(profile.deviations, [], "deviations");
  requireEqual(profile.conformance, { structural: "scoped", runtime: "not-claimed" }, "conformance");
  requireEqual(profile.enforcement, ENFORCEMENT, "enforcement");
  requireEqual(profile.publicSurfaces, PUBLIC_SURFACES, "public surfaces");
  requireEqual(profile.platformModules, platformModules(input.catalog, input.policyCatalog), "platform modules");
  requireEqual(profile.productionEvidence, { catalog: CATALOG_PATH, obligations: OBLIGATIONS }, "production evidence");
  for (const [name, command] of Object.entries(LEAVES)) requireEqual(scripts[name], command, `script ${name}`);
  requireChain(scripts.check, ["architecture:check"], "check");
  requireChain(scripts["check:fast"], ["architecture:check:fast"], "check:fast");
  for (const gate of ["architecture:check", "architecture:check:fast"]) {
    const required = Object.values(ENFORCEMENT).filter(command =>
      gate === "architecture:check" || command !== ENFORCEMENT.productionSources);
    requireChain(scripts[gate], [...required, "evidence:custody:test"], gate);
  }
  const jobs = object(object(input.workflow, "workflow").jobs, "CI jobs");
  const ci = object(jobs.check, "CI check job");
  requireCondition(ci.if === undefined && ci["continue-on-error"] === undefined && list(ci.steps, "CI steps").some(value => {
    const step = object(value, "CI step");
    return step.run === "pnpm check" && step.if === undefined && step["continue-on-error"] === undefined;
  }), "CI check job must run the blocking full gate");
  const metadata = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(document)?.[1];
  const parsedHeader: unknown = metadata === undefined ? undefined : parseYaml(metadata);
  const header = object(parsedHeader, "document metadata");
  requireCondition(header.id === "architecture.feature-module-standard" && header.type === "architecture" && header.status === "accepted" && header.owner === "architecture", "document metadata is not the adopted profile");
  for (const value of [STANDARD.sha256, PROFILE_PATH, "provisional-packages", "not-claimed"]) {
    requireCondition(document.includes(value), `document omits ${value}`);
  }
  requireCondition(index.includes("(architecture/feature-module-standard-profile.md)"), "docs index must link the profile");
  requireCondition(navigation.includes(`(${PROFILE_DOCUMENT})`), "agent navigation must link the profile");
  const boundaries = list(sourcePolicy.boundaries, "boundaries").map(value => object(value, "boundary"));
  for (const path of ["architecture/checks/feature-module-standard-profile.ts", "tests/feature-module-standard-profile.test.ts"]) {
    const matches = boundaries.filter(boundary => list(boundary.roots, "boundary roots").includes(path));
    const match = matches.at(0);
    requireCondition(matches.length === 1 && match !== undefined && match.dependencyMode === "development" && list(match.entrypoints, "entrypoints").includes(path), `${path} must remain a governed development entrypoint`);
  }
  governedProduction(sourcePolicy, adoptedPackages(input.catalog, input.policyCatalog));
}

interface TitleProfileInput {
  readonly profile: unknown;
  readonly manifest: unknown;
  readonly sourcePolicy: unknown;
  readonly evidenceSha256: string;
  readonly enforcementConfigurationSha256: string;
  readonly workspace: unknown;
}

export function validateTitleTestProfile(input: TitleProfileInput): void {
  requireEqual(input.profile, TITLE_PROFILE, "Title TEST profile pin/scope/evidence");
  requireEqual(input.evidenceSha256, TITLE_PROFILE.evidence.sha256, "Title TEST evidence bytes");
  requireEqual(input.enforcementConfigurationSha256, TITLE_PROFILE.enforcementConfiguration.sha256, "Title TEST compiler configuration bytes");
  const manifest = object(input.manifest, "Title manifest");
  const scripts = object(manifest.scripts, "Title scripts");
  requireEqual(scripts[TITLE_PROFILE.enforcement], TITLE_CMS_COMMAND, "Title TEST command");
  for (const name of ["check", "check:fast"]) {
    requireChain(scripts[name], [TITLE_PROFILE.enforcement], `Title ${name}`);
  }
  const development = object(manifest.devDependencies, "Title development cohort");
  const catalog = object(object(input.workspace, "Title workspace").catalog, "Title catalog");
  for (const [name, version] of Object.entries(TITLE_PROFILE.cohort)) {
    requireEqual(development[name], "catalog:", `Title TEST cohort reference ${name}`);
    requireEqual(catalog[name], version, `Title TEST cohort ${name}`);
  }
  const policy = object(input.sourcePolicy, "Title source policy");
  const roots = list(policy.governedRoots, "Title governed roots");
  const boundaries = list(policy.boundaries, "Title boundaries").map(value => object(value, "Title boundary"));
  for (const path of Object.values(TITLE_PROFILE.scope)) {
    requireCondition(roots.some(root => typeof root === "string" && (path === root || path.startsWith(`${root}/`))),
      `${path} must remain covered by a Title governed root`);
    const matches = boundaries.filter(boundary => list(boundary.roots, "Title roots")
      .some(root => typeof root === "string" && (path === root || path.startsWith(`${root}/`))));
    const match = matches.at(0);
    requireCondition(matches.length === 1 && match !== undefined && match.dependencyMode === "development" &&
      list(match.entrypoints, "Title entrypoints").includes(path), `${path} must remain a governed Title TEST entrypoint`);
  }
}

export async function checkFeatureModuleProfile(root: string): Promise<void> {
  const read = (path: string) => readFile(join(root, path), "utf8");
  const [profile, manifest, catalog, policyCatalog, document, index, navigation, sourcePolicy, workflow] =
    await Promise.all([
      read(PROFILE_PATH),
      read("package.json"),
      read(CATALOG_PATH),
      read(POLICY_CATALOG_PATH),
      read(PROFILE_DOCUMENT),
      read("docs/README.md"),
      read("AGENTS.md"),
      read("architecture/foundation/source-dependencies.yaml"),
      read(".github/workflows/ci.yml"),
    ]);
  validateFeatureModuleProfile({
    profile: parseStrictJson(profile),
    manifest: parseStrictJson(manifest),
    catalog: parseStrictJson(catalog),
    policyCatalog: parseStrictJson(policyCatalog),
    document,
    index,
    navigation,
    sourcePolicy: parseYaml(sourcePolicy),
    workflow: parseYaml(workflow),
  });
  const titleProfile = parseStrictJson(await read(TITLE_PROFILE_PATH));
  const evidence = await readFile(join(root, TITLE_PROFILE.evidence.path));
  validateTitleTestProfile({ profile: titleProfile, manifest: parseStrictJson(manifest), sourcePolicy: parseYaml(sourcePolicy),
    enforcementConfigurationSha256: createHash("sha256").update(await readFile(join(root, TITLE_PROFILE.enforcementConfiguration.path))).digest("hex"),
    evidenceSha256: createHash("sha256").update(evidence).digest("hex"), workspace: parseYaml(await read("pnpm-workspace.yaml")) });
  await Promise.all([...AUTHORITIES, ...Object.values(TITLE_PROFILE.scope), ...PUBLIC_SURFACES.flatMap(surface => surface.paths)].map(read));
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const root = fileURLToPath(new URL("../..", import.meta.url));
    await checkFeatureModuleProfile(root);
    const profile = object(parseStrictJson(await readFile(join(root, PROFILE_PATH), "utf8")), "profile");
    const errors = await checkPlatformModules(root, profile.platformModules);
    requireCondition(errors.length === 0, `platform modules\n${errors.join("\n")}`);
    console.log(
      "Feature Module Standard profile passed (catalog packages; scoped Title TEST CMS pins and command paths).",
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
