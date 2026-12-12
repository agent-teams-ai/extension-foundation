import { readFile, writeFile } from "node:fs/promises";
import { CatalogRefusal, type CatalogCheckpoint, type CatalogSourceDescriptor } from "@extension-foundation/catalog";
import { bootstrapCatalogCache, readCatalog } from "@extension-foundation/node-catalog";

// This disposable Host uses only the common public API of the old and new pair.
// It alone persists the actual accepted checkpoint; no parent fabricates one.
const input = JSON.parse(process.argv.at(2) ?? "null") as {
  readonly source: CatalogSourceDescriptor;
  readonly metadataDirectory: string;
  readonly targetDirectory: string;
  readonly checkpointFile: string;
  readonly bootstrap?: readonly number[];
};
const previous = input.bootstrap === undefined
  ? JSON.parse(await readFile(input.checkpointFile, "utf8")) as CatalogCheckpoint : undefined;
if (input.bootstrap !== undefined) bootstrapCatalogCache(input.source, input.metadataDirectory, Uint8Array.from(input.bootstrap));
const identity = { processId: process.pid, roots: [import.meta.resolve("@extension-foundation/catalog"),
  import.meta.resolve("@extension-foundation/node-catalog")] };
try {
  const facts = await readCatalog({ source: input.source, metadataDirectory: input.metadataDirectory,
    targetDirectory: input.targetDirectory, now: () => new Date() }, previous);
  await writeFile(input.checkpointFile, JSON.stringify(facts.checkpoint), input.bootstrap === undefined ? {} : { flag: "wx" });
  process.stdout.write(JSON.stringify({ ...identity, status: "accepted", facts }));
} catch (error) {
  if (!(error instanceof CatalogRefusal)) throw error;
  process.stdout.write(JSON.stringify({ ...identity, status: "refused", reason: error.reason }));
}
