import type { AssetDelivery, ConnectionDisplayPolicy, PluginFiles } from "@extension-foundation/host";

/** The application supplies this owner only in a measured, trusted composition. */
export interface NotesClaimPolicy {
  readonly assets: { readonly forAttachment: (connection: number) => Pick<AssetDelivery, "acquire" | "onRetired"> };
  readonly claims: { readonly scope: NonNullable<ConnectionDisplayPolicy["claimScope"]>;
    readonly forAttachment: (connection: number) => Pick<AssetDelivery, "onRetired"> };
}

/** Ordinary Notes has no measured production admission profile. */
export function claimPolicy(_files: Pick<PluginFiles, "read">): NotesClaimPolicy | undefined { return undefined; }
