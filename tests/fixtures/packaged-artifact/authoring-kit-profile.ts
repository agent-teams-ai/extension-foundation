/** One generated private development fixture, not a published SDK or stable SPI. */
import type { ProjectKitEvidence } from "./project-kit-profile.js";
export const authoringKitProfile = "review-authoring-kit-v1";
export const authoringHostName = "@ef-qualification/review-authoring-host";
export const authoringKitFile = "review-authoring-kit.tgz";
export const authoringHostFile = "ef-qualification-review-authoring-host-0.0.0.tgz";
export const authoringKitFiles = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "review-author.mjs", "run-host.mjs", "install-native-tools.mjs"] as const;
export const authoringRegistryPeers = ["@get-modular/core", "@get-modular/assembly", "@get-modular/effect", "effect"] as const;
/** Private TEST fixtures and the qualified LMU archive keep these exact versions. */
export const authoringFixturePeers = {
  "@ef-qualification/document-review-contract": "0.0.0", "@ef-qualification/candidate-admission": "0.0.0",
  "live-module-updates": "0.2.0",
} as const;
/** Released Foundation peers use the version from their own package manifest. */
export const authoringFoundationPeers = ["@extension-foundation/core", "@extension-foundation/node-artifact"] as const;
export const authoringLocalPeerNames = [...Object.keys(authoringFixturePeers), ...authoringFoundationPeers] as const;

export interface AuthoringKitArchive {
  readonly file: string;
  readonly digest: string;
}
export interface AuthoringKitManifest {
  readonly profile: typeof authoringKitProfile;
  readonly archives: Readonly<Record<string, AuthoringKitArchive>>;
  readonly referenceAuthor: AuthoringKitArchive;
  readonly declarations: string;
  readonly files: Readonly<Record<(typeof authoringKitFiles)[number], string>>;
  readonly project: ProjectKitEvidence;
  readonly toolchain: { readonly node: string; readonly pnpm: string; readonly typescript: string; readonly esbuild: string };
}
