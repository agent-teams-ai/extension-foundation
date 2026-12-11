import type { CatalogSourceDescriptor } from "@extension-foundation/catalog";

export interface CatalogReaderOptions {
  readonly source: CatalogSourceDescriptor;
  readonly metadataDirectory: string;
  readonly targetDirectory: string;
  readonly now: () => Date;
}

