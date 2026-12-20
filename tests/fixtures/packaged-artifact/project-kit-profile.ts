import type { titleKitProfile, titleLmuVersion } from "./title-kit-profile.ts";

/** Editable private project reference; ordinary libraries retain their own identities. */
export const projectKitProfile = "project-review-integration-v1";
export const projectLmuVersion = "0.4.0";
export const projectLmuArchive = "live-module-updates-0.4.0.tgz";
export const projectLmuDigest = "4c9b29448d1ebeb76c2c48b4a8008c06e8348b8afbe768e42121adb0c49aadb8";

interface ProjectKitEvidenceBody {
  readonly sources: Readonly<Record<string, string>>;
  readonly files: Readonly<Record<string, string>>;
  readonly archives: Readonly<Record<string, { readonly file: string; readonly digest: string }>>;
  readonly lock: string;
}

export type ProjectKitEvidence = ProjectKitEvidenceBody & (
  | { readonly profile: typeof projectKitProfile; readonly lmu: { readonly version: typeof projectLmuVersion; readonly sha256: string } }
  | { readonly profile: typeof titleKitProfile; readonly lmu: { readonly version: typeof titleLmuVersion; readonly sha256: string } }
);
