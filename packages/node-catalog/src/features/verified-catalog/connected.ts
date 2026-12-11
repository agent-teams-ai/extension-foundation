import type { CatalogCheckpoint, CatalogFacts, CatalogSourceDescriptor } from "@extension-foundation/catalog";
import type { CatalogReaderOptions } from "./contracts.ts";
import { bootstrapCatalogCache as bootstrap, readCatalogWithTransport } from "./tuf-source.ts";

/** Explicit first-use bootstrap; never repair or reset an accepted cache. */
export function bootstrapCatalogCache(source: CatalogSourceDescriptor, metadataDirectory: string, root: Uint8Array): void {
  bootstrap(source, metadataDirectory, root);
}

/** Refresh the selected authority, preserving strict metadata and payload expiry. */
export function readCatalog(options: CatalogReaderOptions, previous?: CatalogCheckpoint): Promise<CatalogFacts> {
  return readCatalogWithTransport(options, previous);
}
