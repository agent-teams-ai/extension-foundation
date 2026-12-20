import type { NodeArtifactTools, ArtifactRequest } from "@extension-foundation/node-artifact";

export type SerializedTitleArtifact = Omit<ArtifactRequest, "signatureBundle"> & { readonly signatureBytes: readonly number[] };

/** Serialized input to the installed TEST Host; no authority or implementation crosses this boundary. */
export interface ChainInputs { readonly tools: NodeArtifactTools; readonly stagingRoot: string; readonly artifacts: readonly SerializedTitleArtifact[] }

/** Separate installed LMU0.4 isolated title profile, using only emulated Host identities/data. */
export interface IsolatedTitleInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly scratchRoot: string;
  readonly imageId: `sha256:${string}`;
  readonly dockerPath: string;
  readonly dockerUseSudo: boolean;
  readonly initial: readonly SerializedTitleArtifact[];
  readonly replacement: readonly SerializedTitleArtifact[];
  readonly borrowedDataPath: string;
  readonly reportPath: string;
  readonly cleanupJournalRoot: string;
}

/** Plain TEST transport shared by Root coordinator and the isolated Title0.5 worker. */
export type TitleProviderRemovalInputs = Pick<IsolatedTitleInputs,
  "tools" | "stagingRoot" | "scratchRoot" | "cleanupJournalRoot" | "imageId" | "dockerPath" | "dockerUseSudo"> & {
  readonly artifacts: readonly SerializedTitleArtifact[];
};
