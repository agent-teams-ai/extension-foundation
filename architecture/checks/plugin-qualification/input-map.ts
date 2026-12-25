import { qualificationSourceInputs } from "../admission-evidence/qualification-profile.ts";

export const profiles = ["native", "registry", "desktop", "notes"] as const;
export type Profile = typeof profiles[number];

// Reuse the admitted package input closure. The broad tests root is refined
// below; an unclassified changed test still selects every profile.
const sharedRoots = [
  ...qualificationSourceInputs.roots.filter(path => path !== "tests"),
  "packages", "architecture", ".github",
];
const sharedFiles = new Set([
  ...qualificationSourceInputs.files, "AGENTS.md", "foundation.config.yaml",
  "tsconfig.tooling.json", "tests/plugin-qualification-selection.test.ts",
  "tests/fixtures/packaged-artifact/consumer.ts",
  "tests/fixtures/packaged-artifact/remote-consumer.ts",
  "fixtures/composed-review-consumer/qualification/title-removal-crash-worker.ts",
  "fixtures/composed-review-consumer/qualification/title-removal-stage.test.ts",
  ...["publication-source", "native-tools", "install-native-tools", "install-consumer", "packed.qualification"]
    .map(name => "tests/qualification/artifact/" + name + ".ts"),
]);
const registryDesktopFiles = new Set(
  ["artifact-publication", "registry-fixture", "registry-https", "registry-tls"]
    .map(name => "tests/qualification/artifact/" + name + ".ts"),
);
const registryFiles = new Set(
  ["artifact-publication", "registry-fixture", "registry-https", "authenticated-registry",
    "ghcr-registry", "remote-registry", "registry.qualification"]
    .map(name => "tests/qualification/artifact/" + name + ".ts"),
);
// Exact maintained title-rule TEST execution inputs. These select the finite native
// campaign; this classification makes no production runtime or isolation claim.
const titleNativeFiles = new Set([
  "tests/title-host-policy.test.ts",
  "tests/title-runtime-memory-evidence.test.ts",
  "tests/qualification/artifact/title-provider-removal.ts",
  "fixtures/composed-review-consumer/qualification/title-provider-removal.ts",
  "fixtures/composed-review-consumer/qualification/title-provider-removal-composition.ts",
  "fixtures/composed-review-consumer/chain-review-controls.ts",
  "tests/qualification/title-runtime.ts",
  "tests/qualification/artifact/title-runtime-memory-evidence.ts",
  "tests/qualification/artifact/title-authoring-cli.ts",
  "tests/qualification/artifact/title-authoring-qualification.ts",
  "tests/qualification/artifact/authoring-actions.ts",
  "tests/qualification/artifact/authoring-actions.test.ts",
  "tests/qualification/artifact/chain-wasm-qualification.ts",
  "tests/fixtures/packaged-artifact/title-rule-wasm-source.ts",
  "tests/fixtures/packaged-artifact/title-rule-contract.ts",
  "tests/fixtures/packaged-artifact/title-test-runtime-adapter.ts",
  "tests/fixtures/packaged-artifact/title-author-starter.wat",
  "tests/fixtures/packaged-artifact/title-chain-inputs.ts",
  "tests/fixtures/packaged-artifact/title-authoring-session.ts",
  "fixtures/composed-review-consumer/chain-wasm-source.ts",
  "fixtures/composed-review-consumer/chain-wasm-composition.ts",
  "fixtures/composed-review-consumer/chain-wasm-conformance.ts",
  "fixtures/composed-review-consumer/chain-wasm-consumer.ts",
  "fixtures/composed-review-consumer/qualification/title-chain-consumer.ts",
]);
const within = (path: string, root: string): boolean => path === root || path.startsWith(root + "/");

/** Consumer-owned affected-input map, loaded only from the trusted base. */
export function affectedProfiles(path: string): readonly Profile[] {
  // Native fixture inputs also belong to the mandatory package producer. In
  // this separate Plugin matrix they retain their actual native execution owner;
  // the complete fixture (including README) remains selected and source-bound.
  if (within(path, "fixtures/extism-native-profile") || within(path, "fixtures/extism-title-profile") ||
      titleNativeFiles.has(path)) return ["native"];
  // Notes application inputs, and the packages that only it consumes. Placed
  // before the shared roots so that these edits do not run the older profiles.
  if (["fixtures/notes", "fixtures/notes-contract", "fixtures/plugins", "packages/host", "packages/kit"]
    .some(root => within(path, root))) return ["notes"];
  if (sharedFiles.has(path) || sharedRoots.some(root => within(path, root))) return profiles;
  if (within(path, "tests/fixtures/packaged-artifact/electron") ||
      path === "tests/qualification/artifact/electron-host.ts") return ["desktop"];
  if (registryDesktopFiles.has(path)) return ["registry", "desktop"];
  if (registryFiles.has(path) ||
      (path.startsWith("tests/qualification/artifact/harbor-") && path.endsWith(".ts"))) return ["registry"];
  // Exact passive documentation categories only. Policy, contracts, instructions
  // and package README files are not excluded merely because they are Markdown.
  if (path === "README.md" || path === "docs/README.md" ||
      (path.startsWith("docs/research/") && path.endsWith(".md"))) return [];
  return profiles; // Unknown inputs always select all affected profiles.
}
