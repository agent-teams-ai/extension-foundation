import { readCatalog, readCatalogBundle, type CatalogReaderOptions } from "@extension-foundation/node-catalog";
import type { CatalogCheckpoint } from "@extension-foundation/catalog";

// Disposable child-process consumer. The test owns this local JSON invocation;
// trust, source/cache bindings and downloaded payloads still use real admission.
const input = JSON.parse(process.argv[2] ?? "null") as Omit<CatalogReaderOptions, "now"> & {
  readonly previous?: CatalogCheckpoint;
  readonly bundleDirectory?: string;
};
if (input.bundleDirectory) globalThis.fetch = async () => { throw new Error("Offline consumer attempted network access"); };
const options = { ...input, now: () => new Date() };
const facts = input.bundleDirectory ? await readCatalogBundle(options, input.bundleDirectory, input.previous) : await readCatalog(options, input.previous);
process.stdout.write(JSON.stringify(facts));
