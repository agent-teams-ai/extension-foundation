import { readFileSync } from "node:fs";

interface SourceInputSelection {
  readonly roots: readonly string[];
  readonly files: readonly string[];
}

export const qualificationWorkflow = ".github/workflows/package-conformance.yml";
export const qualificationRepository = "agent-teams-ai/extension-foundation";

/** Qualified archives and consumer peers follow each package's own reviewed manifest version. */
export function qualifiedPackageVersion(packageRoot: `packages/${string}`): string {
  const manifest: unknown = JSON.parse(readFileSync(new URL(`../../../${packageRoot}/package.json`, import.meta.url), "utf8"));
  const version = typeof manifest === "object" && manifest !== null && "version" in manifest ? manifest.version : undefined;
  if (typeof version !== "string" || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u.test(version)) {
    throw new Error(`${packageRoot}/package.json must declare one exact release version`);
  }
  return version;
}

export interface ReleasedPackage {
  readonly packageId: string;
  readonly packageRoot: `packages/${string}`;
  readonly name: string;
}

function catalogJson(root: URL, path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, root), "utf8"));
}

/** The publish list: the entries of the policy catalog that are marked released. */
export function releasedPackages(root: URL = new URL("../../../", import.meta.url)): readonly ReleasedPackage[] {
  const policy = catalogJson(root, "architecture/package-policy-catalog.json") as { packages: Record<string, { released: boolean }> };
  const catalog = catalogJson(root, "architecture/package-catalog.json") as
    { packages: { id: string; path: `packages/${string}`; package_name: string }[] };
  return Object.entries(policy.packages).filter(([, entry]) => entry.released).map(([id]) => {
    const found = catalog.packages.find(entry => entry.id === id);
    if (found === undefined) throw new Error(`${id} is released but is not in the package catalog`);
    return { packageId: id, packageRoot: found.path, name: found.package_name };
  });
}

export function qualifiedArchiveName(packageRoot: `packages/${string}`): string {
  return `extension-foundation-${packageRoot.slice("packages/".length)}-${qualifiedPackageVersion(packageRoot)}.tgz`;
}

/** Closed source roots include newly added files; generated outputs are separate artifacts. */
export const qualificationSourceInputs: SourceInputSelection = {
  roots: ["architecture/checks", "architecture/tooling", "architecture/scaffolding-plans", "architecture/scaffolding-intents",
    "packages/core/src", "packages/core/test", "packages/node-artifact/src", "packages/node-artifact/test",
    "packages/node-artifact/qualification", "packages/catalog/src", "packages/catalog/test",
    "packages/node-catalog/src", "packages/node-catalog/test", "packages/artifact-planner/src",
    "packages/artifact-planner/test", "packages/artifact-planner/solver", "packages/artifact-planner/tooling", "tests",
    "fixtures/qualification-toy-package", "fixtures/pubgrub-wasm-spike/ts", "fixtures/composed-review-consumer", "fixtures/extism-native-profile", "fixtures/extism-title-profile",
    "fixtures/packaged-browser"],
  files: ["LICENSE", ".node-version", ".npmrc", qualificationWorkflow, "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    ".github/workflows/ci.yml", ".github/workflows/plugin-qualification.yml",
    "tsconfig.json", "tsconfig.node-adapter.json", "tsconfig.qualification.json", "tsconfig.tooling.json", "architecture/package-catalog.json", "architecture/package-policy-catalog.json",
    "architecture/foundation/source-dependencies.yaml", "architecture/foundation/scaffolding.yaml",
    "architecture/foundation/dependency-declarations.yaml",
    "architecture/feature-module-standard-profile.json", "architecture/decisions/accepted-decisions.json",
    "docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md",
    "docs/decisions/0017-private-catalog-and-artifact-planner-packages.md",
    "docs/decisions/0018-signed-bounded-catalog-candidates.md",
    "docs/decisions/0019-verified-wasm-artifacts-and-finite-native-qualification.md",
    "packages/README.md",
    "packages/core/package.json", "packages/core/tsconfig.json", "packages/core/README.md",
    "packages/core/LICENSE", "packages/core/CHANGELOG.md",
    "packages/node-artifact/package.json", "packages/node-artifact/tsconfig.json", "packages/node-artifact/README.md",
    "packages/node-artifact/LICENSE", "packages/node-artifact/CHANGELOG.md",
    "packages/catalog/package.json", "packages/catalog/tsconfig.json", "packages/catalog/README.md",
    "packages/catalog/LICENSE", "packages/catalog/CHANGELOG.md",
    "packages/node-catalog/package.json", "packages/node-catalog/tsconfig.json", "packages/node-catalog/README.md",
    "packages/node-catalog/LICENSE", "packages/node-catalog/CHANGELOG.md",
    "packages/artifact-planner/package.json", "packages/artifact-planner/tsconfig.json", "packages/artifact-planner/README.md",
    "packages/artifact-planner/LICENSE", "packages/artifact-planner/CHANGELOG.md",
    "packages/host/package.json", "packages/host/tsconfig.json", "packages/host/README.md",
    "packages/host/LICENSE", "packages/host/CHANGELOG.md",
    "packages/kit/package.json", "packages/kit/tsconfig.json", "packages/kit/README.md",
    "packages/kit/LICENSE", "packages/kit/CHANGELOG.md",
    "fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json"],
};

export const qualificationPackages = [
  {
    packageId: "extension.core", packageRoot: "packages/core", consumerId: "qualification.headline-and-quota",
    implementationId: "extension.core.contributions", conformanceVersion: "0.1.0",
    stepName: "Core conformance proof",
    conformanceInputs: { roots: ["tests/fixtures/packaged-core", "fixtures/packaged-browser"], files: ["tests/packaged-core.test.ts",
      "fixtures/pubgrub-wasm-spike/ts/durable-browser-consumer.ts", "fixtures/pubgrub-wasm-spike/ts/durable-browser-driver.ts",
      "fixtures/pubgrub-wasm-spike/ts/portable-browser.ts", "fixtures/pubgrub-wasm-spike/ts/portable-consumer.ts",
      "fixtures/pubgrub-wasm-spike/ts/browser.ts", "fixtures/pubgrub-wasm-spike/ts/qualify.ts",
      "fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json", "pnpm-lock.yaml"] },
  },
  {
    packageId: "extension.node-artifact", packageRoot: "packages/node-artifact", consumerId: "qualification.signed-artifact-host",
    implementationId: "extension.node-artifact.verified-artifact", conformanceVersion: "0.1.0",
    stepName: "Artifact conformance proof",
    conformanceInputs: { roots: ["packages/node-artifact/qualification", "tests/qualification/artifact", "tests/qualification/catalog", "tests/fixtures/packaged-artifact", "fixtures/composed-review-consumer", "fixtures/extism-native-profile", "fixtures/extism-title-profile"], files: ["packages/README.md"] },
  },
  {
    packageId: "extension.catalog", packageRoot: "packages/catalog", consumerId: "qualification.portable-catalog",
    implementationId: "extension.catalog.catalog-resolution", conformanceVersion: "0.1.0",
    stepName: "Catalog conformance proof",
    conformanceInputs: { roots: ["tests/fixtures/packaged-catalog", "tests/qualification/catalog"], files: ["tests/qualification/artifact/native-tools.ts",
      "tests/fixtures/packaged-artifact/authoring-kit-profile.ts",
      "tests/fixtures/packaged-artifact/project-kit-profile.ts", "tests/fixtures/packaged-artifact/title-kit-profile.ts",
      "fixtures/pubgrub-wasm-spike/ts/portable-browser.ts", "fixtures/pubgrub-wasm-spike/ts/portable-consumer.ts",
      "fixtures/pubgrub-wasm-spike/ts/browser.ts", "fixtures/pubgrub-wasm-spike/ts/qualify.ts",
      "fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json", "pnpm-lock.yaml"] },
  },
  {
    packageId: "extension.node-catalog", packageRoot: "packages/node-catalog", consumerId: "qualification.strict-tuf-catalog",
    implementationId: "extension.node-catalog.verified-catalog", conformanceVersion: "0.1.0",
    stepName: "Node catalog conformance proof",
    conformanceInputs: { roots: ["tests/fixtures/packaged-catalog", "tests/qualification/catalog"], files: ["tests/qualification/artifact/native-tools.ts",
      "tests/fixtures/packaged-artifact/authoring-kit-profile.ts",
      "tests/fixtures/packaged-artifact/project-kit-profile.ts", "tests/fixtures/packaged-artifact/title-kit-profile.ts"] },
  },
  {
    packageId: "extension.artifact-planner", packageRoot: "packages/artifact-planner", consumerId: "qualification.node-chromium-artifact-planner",
    implementationId: "extension.artifact-planner.artifact-planning", conformanceVersion: "0.1.0",
    stepName: "Planner conformance proof",
    conformanceInputs: { roots: ["fixtures/pubgrub-wasm-spike/ts", "packages/artifact-planner/test", "fixtures/packaged-browser"],
      files: ["fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json",
        "pnpm-lock.yaml", "pnpm-workspace.yaml"] },
  },
  {
    packageId: "extension.host", packageRoot: "packages/host", consumerId: "qualification.installed-plugin-host",
    implementationId: "extension.host.installations", conformanceVersion: "0.1.0",
    stepName: "Host conformance proof",
    conformanceInputs: { roots: ["packages/host/test", "fixtures/notes", "fixtures/plugins"],
      files: ["packages/host/package.json", "packages/host/tsconfig.json", "pnpm-lock.yaml"] },
  },
  {
    packageId: "extension.kit", packageRoot: "packages/kit", consumerId: "qualification.author-kit-packing",
    implementationId: "extension.kit.packing", conformanceVersion: "0.1.0",
    stepName: "Kit conformance proof",
    conformanceInputs: { roots: ["packages/kit/test", "packages/kit/templates"],
      files: ["packages/kit/package.json", "packages/kit/tsconfig.json", "pnpm-lock.yaml"] },
  },
] as const;
