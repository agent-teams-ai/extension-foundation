import type { titleKitProfile, titleLmuVersion } from "./title-kit-profile.ts";

/** Editable private project reference; ordinary libraries retain their own identities. */
export const projectKitProfile = "project-review-integration-v1";
export const projectLmuVersion = "0.4.0";
export const projectLmuArchive = "live-module-updates-0.4.0.tgz";
export const projectLmuDigest = "4c9b29448d1ebeb76c2c48b4a8008c06e8348b8afbe768e42121adb0c49aadb8";

export interface ProjectKitEvidence {
  readonly profile: typeof projectKitProfile | typeof titleKitProfile;
  readonly lmu: { readonly version: typeof projectLmuVersion | typeof titleLmuVersion; readonly sha256: string };
  readonly sources: Readonly<Record<string, string>>;
  readonly files: Readonly<Record<string, string>>;
  readonly archives: Readonly<Record<string, { readonly file: string; readonly digest: string }>>;
  readonly lock: string;
}
