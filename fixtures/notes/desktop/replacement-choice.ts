import type { InstallPreview } from "@extension-foundation/host";
import type { PluginClient } from "@extension-foundation/host/client";

export interface ReplacementOffer { readonly target: string; readonly contribution: string }

/** Only offers displayed in this exact review can be selected in this fixture. */
export function reviewedReplacements(preview: InstallPreview): readonly ReplacementOffer[] {
  return preview.manifest.contributes.filter(item => item.action === "replace")
    .map(item => ({ target: item.target, contribution: item.id }));
}

export function submitReplacement(client: PluginClient, offer: ReplacementOffer, selected: boolean) {
  return client.do.choose({ target: offer.target, ...(selected ? { contribution: offer.contribution } : {}) });
}
