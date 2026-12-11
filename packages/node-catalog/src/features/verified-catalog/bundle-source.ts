import {
  closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync,
  readFileSync, readdirSync, readSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Fetcher } from "tuf-js";
import { CatalogRefusal, type CatalogCheckpoint, type CatalogFacts } from "@extension-foundation/catalog";
import { readCatalogWithTransport } from "./tuf-source.ts";
import type { CatalogReaderOptions } from "./contracts.ts";

// A real read-only directory of standard TUF repository files. It is not a new
// signed bundle protocol, cached-only trust bypass or production custody store.
class DirectoryFetcher implements Fetcher {
  private readonly directory: string;
  private readonly options: CatalogReaderOptions;
  constructor(directory: string, options: CatalogReaderOptions) {
    this.directory = directory;
    this.options = options;
  }

  async downloadBytes(address: string, maxLength: number): Promise<Buffer> {
    let location: string | undefined;
    for (const [kind, base] of [["metadata", this.options.source.metadataUrl], ["targets", this.options.source.targetsUrl]] as const) {
      // Match the standard URL normalization used by tuf-js when it joins a
      // base with a file name. The configured authority descriptor stays intact.
      const prefix = new URL(base.endsWith("/") ? base : base + "/").href;
      if (!address.startsWith(prefix)) continue;
      const name = address.slice(prefix.length);
      const allowed = kind === "metadata" ? /^(?:timestamp|[1-9][0-9]*\.(?:root|snapshot|targets))\.json$/ : /^[0-9a-f]{64}\.catalog\.json$/;
      if (!allowed.test(name)) continue;
      if (!lstatSync(join(this.directory, kind)).isDirectory()) throw new CatalogRefusal("invalid-bundle");
      location = join(this.directory, kind, name);
    }
    if (!location || !Number.isSafeInteger(maxLength) || maxLength < 0) throw new CatalogRefusal("invalid-bundle");
    if (!lstatSync(location).isFile()) throw new CatalogRefusal("invalid-bundle");
    const limit = Math.min(maxLength, 65_536);
    const descriptor = openSync(location, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      if (!fstatSync(descriptor).isFile()) throw new CatalogRefusal("invalid-bundle");
      const bytes = Buffer.alloc(limit + 1);
      let used = 0;
      while (used < bytes.length) {
        const count = readSync(descriptor, bytes, used, bytes.length - used, null);
        if (count === 0) break;
        used += count;
      }
      if (used > limit) throw new CatalogRefusal("invalid-bundle");
      return bytes.subarray(0, used);
    } finally { closeSync(descriptor); }
  }

  async downloadFile<T>(address: string, maxLength: number, handler: (file: string) => Promise<T>): Promise<T> {
    const bytes = await this.downloadBytes(address, maxLength);
    const temporary = mkdtempSync(join(tmpdir(), "ef-catalog-import-"));
    try {
      const file = join(temporary, "captured");
      writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
      return await handler(file); // Updater verifies these captured bytes itself.
    } finally { rmSync(temporary, { recursive: true, force: true }); }
  }
}

export async function readCatalogBundle(
  options: CatalogReaderOptions, directory: string, previous?: CatalogCheckpoint,
): Promise<CatalogFacts> {
  const captured = Object.freeze({ ...options, source: Object.freeze({ ...options.source }) });
  // Updater's HTTP missing-root error is not a root export. Its supported
  // rotation limit lets this finite directory provide exactly the available
  // sequential roots without importing an internal upstream error class.
  const root: unknown = JSON.parse(readFileSync(join(captured.metadataDirectory, "root.json"), "utf8"));
  if (typeof root !== "object" || root === null || !("signed" in root) ||
      typeof root.signed !== "object" || root.signed === null || !("version" in root.signed) ||
      typeof root.signed.version !== "number" || !Number.isSafeInteger(root.signed.version) || root.signed.version < 1) {
    throw new CatalogRefusal("invalid-bundle");
  }
  if (!lstatSync(join(directory, "metadata")).isDirectory()) throw new CatalogRefusal("invalid-bundle");
  const files = readdirSync(join(directory, "metadata"));
  if (files.length > 64) throw new CatalogRefusal("invalid-bundle");
  const versions = new Set(files.filter(file => /^[1-9][0-9]*\.root\.json$/.test(file)).map(file => Number(file.split(".").at(0))));
  if ([...versions].some(version => !Number.isSafeInteger(version))) throw new CatalogRefusal("invalid-bundle");
  const current = root.signed.version;
  const latest = Math.max(current, ...versions);
  const count = latest - current;
  if (count > 8 || Array.from({ length: count }, (_, index) => current + index + 1).some(version => !versions.has(version))) {
    throw new CatalogRefusal("invalid-bundle");
  }
  return readCatalogWithTransport(captured, previous, { fetcher: new DirectoryFetcher(directory, captured), rootRotationCount: count });
}
