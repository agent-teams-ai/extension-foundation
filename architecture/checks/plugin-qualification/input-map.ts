import { qualificationSourceInputs } from "../admission-evidence/qualification-profile.ts";

export const profiles = ["native", "registry", "desktop"] as const;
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
const within = (path: string, root: string): boolean => path === root || path.startsWith(root + "/");

/** Consumer-owned affected-input map, loaded only from the trusted base. */
export function affectedProfiles(path: string): readonly Profile[] {
  // Native fixture inputs also belong to the mandatory package producer. In
  // this separate Plugin matrix they retain their actual native execution owner;
  // the complete fixture (including README) remains selected and source-bound.
  if (within(path, "fixtures/extism-native-profile")) return ["native"];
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
