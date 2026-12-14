import type { SourceInputSelection } from "./contracts.ts";

export const qualificationWorkflow = ".github/workflows/package-conformance.yml";
export const qualificationJob = "package-conformance";
export const qualificationRepository = "agent-teams-ai/extension-foundation";
export const qualificationRepositoryId = 1333298097;

/** Closed source roots include newly added files; generated outputs are separate artifacts. */
export const qualificationSourceInputs: SourceInputSelection = {
  roots: ["architecture/checks", "architecture/tooling", "architecture/scaffolding-plans", "architecture/scaffolding-intents",
    "packages/core/src", "packages/core/test", "packages/node-artifact/src", "packages/node-artifact/test",
    "packages/node-artifact/qualification", "packages/catalog/src", "packages/catalog/test",
    "packages/node-catalog/src", "packages/node-catalog/test", "packages/artifact-planner/src",
    "packages/artifact-planner/test", "packages/artifact-planner/solver", "packages/artifact-planner/tooling", "tests",
    "fixtures/qualification-toy-package", "fixtures/pubgrub-wasm-spike/ts", "fixtures/composed-review-consumer", "fixtures/extism-native-profile",
    "fixtures/packaged-browser"],
  files: ["LICENSE", ".node-version", ".npmrc", qualificationWorkflow, "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    ".github/workflows/ci.yml", ".github/workflows/plugin-qualification.yml",
    "tsconfig.json", "tsconfig.node-adapter.json", "tsconfig.qualification.json", "tsconfig.tooling.json", "architecture/package-catalog.json",
    "architecture/foundation/source-dependencies.yaml", "architecture/foundation/scaffolding.yaml",
    "architecture/foundation/dependency-declarations.yaml",
    "architecture/feature-module-standard-profile.json", "architecture/decisions/accepted-decisions.json",
    "docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md",
    "docs/decisions/0017-private-catalog-and-artifact-planner-packages.md",
    "docs/decisions/0018-signed-bounded-catalog-candidates.md",
    "docs/decisions/0019-verified-wasm-artifacts-and-finite-native-qualification.md",
    "packages/README.md",
    "packages/core/package.json", "packages/core/tsconfig.json", "packages/core/README.md",
    "packages/node-artifact/package.json", "packages/node-artifact/tsconfig.json", "packages/node-artifact/README.md",
    "packages/catalog/package.json", "packages/catalog/tsconfig.json", "packages/catalog/README.md",
    "packages/node-catalog/package.json", "packages/node-catalog/tsconfig.json", "packages/node-catalog/README.md",
    "packages/artifact-planner/package.json", "packages/artifact-planner/tsconfig.json", "packages/artifact-planner/README.md",
    "fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json"],
};

export const qualificationPackages = [
  {
    packageId: "extension.core", packageRoot: "packages/core", consumerId: "qualification.headline-and-quota",
    implementationId: "extension.core.contributions", conformanceVersion: "0.1.0",
    artifactName: "extension-foundation-core-0.0.0.tgz", stepName: "Core conformance proof",
    conformanceInputs: { roots: ["tests/fixtures/packaged-core", "fixtures/packaged-browser"], files: ["tests/packaged-core.test.ts",
      "fixtures/pubgrub-wasm-spike/ts/durable-browser-consumer.ts", "fixtures/pubgrub-wasm-spike/ts/durable-browser-driver.ts",
      "fixtures/pubgrub-wasm-spike/ts/portable-browser.ts", "fixtures/pubgrub-wasm-spike/ts/portable-consumer.ts",
      "fixtures/pubgrub-wasm-spike/ts/browser.ts", "fixtures/pubgrub-wasm-spike/ts/qualify.ts",
      "fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json", "pnpm-lock.yaml"] },
  },
  {
    packageId: "extension.node-artifact", packageRoot: "packages/node-artifact", consumerId: "qualification.signed-artifact-host",
    implementationId: "extension.node-artifact.verified-artifact", conformanceVersion: "0.1.0",
    artifactName: "extension-foundation-node-artifact-0.0.0.tgz", stepName: "Artifact conformance proof",
    conformanceInputs: { roots: ["packages/node-artifact/qualification", "tests/qualification/artifact", "tests/qualification/catalog", "tests/fixtures/packaged-artifact", "fixtures/composed-review-consumer", "fixtures/extism-native-profile"], files: ["packages/README.md"] },
  },
  {
    packageId: "extension.catalog", packageRoot: "packages/catalog", consumerId: "qualification.portable-catalog",
    implementationId: "extension.catalog.catalog-resolution", conformanceVersion: "0.1.0",
    artifactName: "extension-foundation-catalog-0.0.0.tgz", stepName: "Catalog conformance proof",
    conformanceInputs: { roots: ["tests/fixtures/packaged-catalog", "tests/qualification/catalog"], files: ["tests/qualification/artifact/native-tools.ts",
      "tests/fixtures/packaged-artifact/authoring-kit-profile.ts",
      "fixtures/pubgrub-wasm-spike/ts/portable-browser.ts", "fixtures/pubgrub-wasm-spike/ts/portable-consumer.ts",
      "fixtures/pubgrub-wasm-spike/ts/browser.ts", "fixtures/pubgrub-wasm-spike/ts/qualify.ts",
      "fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json", "pnpm-lock.yaml"] },
  },
  {
    packageId: "extension.node-catalog", packageRoot: "packages/node-catalog", consumerId: "qualification.strict-tuf-catalog",
    implementationId: "extension.node-catalog.verified-catalog", conformanceVersion: "0.1.0",
    artifactName: "extension-foundation-node-catalog-0.0.0.tgz", stepName: "Node catalog conformance proof",
    conformanceInputs: { roots: ["tests/fixtures/packaged-catalog", "tests/qualification/catalog"], files: ["tests/qualification/artifact/native-tools.ts",
      "tests/fixtures/packaged-artifact/authoring-kit-profile.ts"] },
  },
  {
    packageId: "extension.artifact-planner", packageRoot: "packages/artifact-planner", consumerId: "qualification.node-chromium-artifact-planner",
    implementationId: "extension.artifact-planner.artifact-planning", conformanceVersion: "0.1.0",
    artifactName: "extension-foundation-artifact-planner-0.0.0.tgz", stepName: "Planner conformance proof",
    conformanceInputs: { roots: ["fixtures/pubgrub-wasm-spike/ts", "packages/artifact-planner/test", "fixtures/packaged-browser"],
      files: ["fixtures/pubgrub-wasm-spike/package.json", "fixtures/pubgrub-wasm-spike/tsconfig.json",
        "pnpm-lock.yaml", "pnpm-workspace.yaml"] },
  },
] as const;
