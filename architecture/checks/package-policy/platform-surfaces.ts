/** Closed platform layout roles. These records classify sources, never grant execution authority. */
export interface PlatformSurface {
  readonly id: string;
  readonly role: "contract-only" | "fixed-feature" | "outer-adapter" | "verified-byte-loader" | "react-adapter";
  readonly files: readonly string[];
  readonly entrypoints: readonly string[];
  readonly tests: readonly { readonly id: string; readonly root: string }[];
}
export interface PlatformLayout {
  readonly surfaces: readonly PlatformSurface[];
  readonly contractFeatures: readonly { readonly name: string; readonly entrypoints: readonly string[] }[];
  readonly testDependencies: readonly { readonly from: string; readonly to: string }[];
}
interface Entry {
  readonly id: string;
  readonly path: string;
  readonly policy: string;
  readonly features: readonly string[];
  readonly platformLayout?: PlatformLayout;
}
const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const keys = (v: unknown, expected: readonly string[]): v is Record<string, unknown> => record(v) &&
  Object.keys(v).sort().join("|") === [...expected].sort().join("|");
const name = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9.-]*$/.test(v);
const source = (v: unknown): v is string => typeof v === "string" &&
  /^src\/(?:[a-z0-9-]+\/)+[a-z0-9.-]+\.(?:ts|tsx)$/.test(v) && !v.startsWith("src/features/") && !v.startsWith("src/composition/");
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(item => typeof item === "string") && new Set(v).size === v.length;
const roles = ["contract-only", "fixed-feature", "outer-adapter", "verified-byte-loader", "react-adapter"];

/** Validated before records can influence topology. No directory or wildcard source grant exists. */
export function platformLayoutErrors(value: unknown, policy: unknown, features: readonly string[]): string[] {
  if (value === undefined) return [];
  const invalid = ["platformLayout must declare closed, non-overlapping platform source and test roles"];
  if (policy !== "platform" || !keys(value, ["surfaces", "contractFeatures", "testDependencies"]) ||
      !Array.isArray(value.surfaces) || !Array.isArray(value.contractFeatures) || !Array.isArray(value.testDependencies)) return invalid;
  const ids = new Set<string>();
  const files = new Set<string>();
  const tests = new Set<string>();
  for (const row of value.surfaces) {
    if (!keys(row, ["id", "role", "files", "entrypoints", "tests"]) || !name(row.id) || ids.has(row.id) ||
        row.id === "composition" || row.id === "test-support" || row.id.startsWith("feature.") || row.id.endsWith(".test") ||
        !roles.includes(String(row.role)) || !strings(row.files) || row.files.length === 0 ||
        !row.files.every(file => source(file) && !files.has(file)) || !strings(row.entrypoints) || row.entrypoints.length === 0 ||
        !row.entrypoints.every(file => (row.files as string[]).includes(file)) || !Array.isArray(row.tests)) return invalid;
    ids.add(row.id);
    row.files.forEach(file => files.add(file));
    for (const test of row.tests) {
      if (!keys(test, ["id", "root"]) || typeof test.id !== "string" || !/^[a-z0-9.-]+\.test$/.test(test.id) ||
          typeof test.root !== "string" || !/^test\/features\/[a-z0-9-]+$/.test(test.root) || tests.has(test.id) ||
          test.id !== `${row.id}.test` || test.root !== `test/features/${row.id}` ||
          features.includes(test.root.slice("test/features/".length))) return invalid;
      tests.add(test.id);
    }
  }
  const contracts = new Set<string>();
  for (const row of value.contractFeatures) {
    if (!keys(row, ["name", "entrypoints"]) || typeof row.name !== "string" || !features.includes(row.name) || contracts.has(row.name) ||
        !strings(row.entrypoints) || row.entrypoints.length === 0 ||
        !row.entrypoints.every(file => file.startsWith(`src/features/${row.name}/contracts/`) && /^[-a-z0-9/]+\.ts$/.test(file))) return invalid;
    contracts.add(row.name);
  }
  const edges = new Set<string>();
  for (const row of value.testDependencies) {
    if (!keys(row, ["from", "to"]) || typeof row.from !== "string" || typeof row.to !== "string" ||
        !features.includes(row.from) || !features.includes(row.to) || row.from === row.to || edges.has(`${row.from}/${row.to}`)) return invalid;
    edges.add(`${row.from}/${row.to}`);
  }
  return [];
}
export const platformSurfaceFiles = (entry: Entry): readonly string[] => entry.platformLayout?.surfaces.flatMap(row => row.files) ?? [];
export const platformSurfaceIds = (entry: Entry): readonly string[] => entry.platformLayout?.surfaces.map(row => `package.${entry.id}.${row.id}`) ?? [];
export const platformContractEntrypoints = (entry: Entry, feature: string): readonly string[] | undefined =>
  entry.platformLayout?.contractFeatures.find(row => row.name === feature)?.entrypoints.map(file => `${entry.path}/${file}`);
export const platformTestEdges = (entry: Entry, feature: string): readonly string[] =>
  entry.platformLayout?.testDependencies.filter(row => row.from === feature).map(row => `package.${entry.id}.feature.${row.to}.test`) ?? [];

interface Boundary {
  readonly id?: string;
  readonly dependencyMode?: string;
  readonly roots?: readonly string[];
  readonly entrypoints?: readonly string[];
  readonly allow?: { readonly boundaries?: readonly string[]; readonly packages?: readonly string[];
    readonly builtins?: readonly string[]; readonly runtimeReferences?: readonly string[] };
}
const boundaryShape = (value: unknown): value is Boundary => record(value) && typeof value.id === "string" &&
  typeof value.dependencyMode === "string" && strings(value.roots) && strings(value.entrypoints) && record(value.allow) &&
  strings(value.allow.boundaries) && strings(value.allow.packages) && strings(value.allow.builtins) && strings(value.allow.runtimeReferences);
const same = (left: unknown, right: readonly string[]): boolean => strings(left) &&
  [...left].sort().join("|") === [...right].sort().join("|");
/** Matches actual policy roots to the reviewed file roster; a sibling cannot inherit a role. */
export function platformSurfaceBoundaryErrors(entry: Entry, packageFiles: readonly string[], boundaries: readonly unknown[],
  allowedEdges: readonly string[]): { readonly errors: readonly string[]; readonly expectedIds: readonly string[] } {
  const errors: string[] = [];
  const expectedIds: string[] = [];
  for (const row of entry.platformLayout?.surfaces ?? []) {
    const id = `package.${entry.id}.${row.id}`;
    const candidate = boundaries.find(item => record(item) && item.id === id);
    const boundary = boundaryShape(candidate) ? candidate : undefined;
    expectedIds.push(id);
    const valid = boundary?.dependencyMode === "runtime" && same(boundary.roots, row.files.map(file => `${entry.path}/${file}`)) &&
      row.files.every(file => packageFiles.includes(`${entry.path}/${file}`)) &&
      same(boundary.entrypoints, row.entrypoints.map(file => `${entry.path}/${file}`)) &&
      boundary.allow?.boundaries?.every(target => allowedEdges.includes(target)) === true &&
      Array.isArray(boundary.allow.packages) && Array.isArray(boundary.allow.builtins) &&
      same(boundary.allow.runtimeReferences, row.role === "verified-byte-loader" ? ["dynamic"] : []);
    const loader = row.role !== "verified-byte-loader" || (entry.id === "extension.host" && entry.path === "packages/host" &&
      row.id === "trial.byte-loader" && same(row.files, ["src/trial/load-bytes.ts"]) && same(boundary?.allow?.boundaries, []) &&
      same(boundary?.allow?.packages, []) && same(boundary?.allow?.builtins, ["node:buffer"]));
    if (!valid || !loader) errors.push(`${entry.id}: surface ${row.id} requires its exact ${row.role} runtime boundary ${id}`);
    for (const test of row.tests) {
      const testId = `package.${entry.id}.${test.id}`;
      expectedIds.push(testId);
      const testCandidate = boundaries.find(item => record(item) && item.id === testId);
      const testBoundary = boundaryShape(testCandidate) ? testCandidate : undefined;
      if (testBoundary?.dependencyMode !== "development" || !same(testBoundary.roots, [`${entry.path}/${test.root}`]) ||
          !packageFiles.some(file => file.startsWith(`${entry.path}/${test.root}/`)) ||
          !testBoundary.entrypoints?.every(file => packageFiles.includes(file) && file.startsWith(`${entry.path}/${test.root}/`)) ||
          !testBoundary.allow?.boundaries?.includes(id) ||
          !testBoundary.allow.boundaries.every(target => [...allowedEdges, `package.${entry.id}.composition`, `package.${entry.id}.test-support`].includes(target))) {
        errors.push(`${entry.id}: surface ${row.id} requires development test boundary ${testId}`);
      }
    }
  }
  return { errors, expectedIds };
}
