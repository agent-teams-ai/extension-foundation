import type { ProjectKitEvidence } from "../../fixtures/packaged-artifact/project-kit-profile.ts";
import { projectKitProfile, projectLmuVersion } from "../../fixtures/packaged-artifact/project-kit-profile.ts";
import { titleKitProfile, titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

declare const common: Pick<ProjectKitEvidence, "sources" | "files" | "archives" | "lock">;
export const projectEvidence: ProjectKitEvidence = { ...common, profile: projectKitProfile, lmu: { version: projectLmuVersion, sha256: "TEST/project" } };
export const titleEvidence: ProjectKitEvidence = { ...common, profile: titleKitProfile, lmu: { version: titleLmuVersion, sha256: "TEST/title" } };
// @ts-expect-error A project profile cannot claim Title's LMU version.
export const crossedProject: ProjectKitEvidence = { ...common, profile: projectKitProfile, lmu: { version: titleLmuVersion, sha256: "TEST/wrong" } };
// @ts-expect-error A Title profile cannot claim the ordinary project's LMU version.
export const crossedTitle: ProjectKitEvidence = { ...common, profile: titleKitProfile, lmu: { version: projectLmuVersion, sha256: "TEST/wrong" } };
export function narrowedVersion(evidence: ProjectKitEvidence) {
  if (evidence.profile === projectKitProfile) {
    const version: typeof projectLmuVersion = evidence.lmu.version; return version;
  }
  const version: typeof titleLmuVersion = evidence.lmu.version; return version;
}
