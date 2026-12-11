import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { CatalogRefusal, type CatalogSourceDescriptor } from "@extension-foundation/catalog";
import { bootstrapCatalogCache, readCatalog } from "../../../src/features/verified-catalog/index.ts";

const source: CatalogSourceDescriptor = {
  authorityId: "authority.fixture", metadataUrl: "https://catalog.example/metadata",
  targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "0".repeat(64),
};

test("a disallowed target transport returns an exact refusal before cache work", async () => {
  equal(await readCatalog({
    source: { ...source, targetsUrl: "file:///not-an-approved-source" },
    metadataDirectory: "/not-acquired/cache", targetDirectory: "/not-acquired/targets", now: () => new Date(),
  }).then(() => "unexpected-success", (error: unknown) =>
    error instanceof CatalogRefusal ? error.reason : "unexpected-error"), "invalid-source");
});

test("unusable source URLs refuse before cache or network work", async () => {
  for (const metadataUrl of ["file:///tmp/catalog", "http://catalog.example/metadata", "https://user:password@catalog.example/",
    "https://catalog.example/?token=secret", "https://catalog.example/#fragment", "not-an-address"]) {
    const selected = { ...source, metadataUrl };
    throws(() => bootstrapCatalogCache(selected, "/not-acquired/cache", new Uint8Array()),
      (error: unknown) => error instanceof CatalogRefusal && error.reason === "invalid-source");
    await rejects(readCatalog({ source: selected, metadataDirectory: "/not-acquired/cache",
      targetDirectory: "/not-acquired/targets", now: () => new Date() }),
    (error: unknown) => error instanceof CatalogRefusal && error.reason === "invalid-source");
  }
});

test("explicit bootstrap binds the exact bytes and cannot reset an existing cache", context => {
  const directory = mkdtempSync(join(tmpdir(), "ef-node-catalog-profile-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const bytes = Buffer.from("untrusted test bytes");
  throws(() => bootstrapCatalogCache(source, directory, bytes),
    (error: unknown) => error instanceof CatalogRefusal && error.reason === "wrong-bootstrap-root");
  deepEqual(readdirSync(directory), []);
  const selected = { ...source, bootstrapRootDigest: "sha256:" + createHash("sha256").update(bytes).digest("hex") };
  // Bootstrap records a caller-pinned starting root; the TUF reader remains
  // responsible for the root's cryptographic and metadata verification.
  bootstrapCatalogCache(selected, directory, bytes);
  deepEqual(readFileSync(join(directory, "root.json")), bytes);
  equal(JSON.parse(readFileSync(join(directory, "catalog-authority.json"), "utf8")).authorityId, source.authorityId);
  throws(() => bootstrapCatalogCache(selected, directory, bytes),
    (error: unknown) => error instanceof CatalogRefusal && error.reason === "cache-already-initialized");
});
