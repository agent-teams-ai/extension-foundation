# Verified Node catalog reader

`@extension-foundation/node-catalog` is the provisional `0.x` Node adapter admitted
by [ADR-0017](../../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md)
and published to npm under
[ADR-0020](../../docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md).
Install it with the same `catalog` version:
`npm install --save-exact @extension-foundation/catalog@0.1.0 @extension-foundation/node-catalog@0.1.0`
(see the [package releases guide](../../docs/architecture/package-releases.md)).
It uses the official `tuf-js` 6.0.3 updater for signed metadata and target
verification, then delegates payload and checkpoint validation to
`@extension-foundation/catalog`. It owns no catalog service, publisher key store,
Host permission store, dependency resolver or live-update lifecycle.

The public root exports only `bootstrapCatalogCache`, `readCatalog`,
`readCatalogBundle` and the `CatalogReaderOptions` type. The transport seam and
TUF SDK types remain internal. Importing the root does not refresh a catalog,
read a cache, acquire a process or start network activity.

## Explicit bootstrap and connected read

The Host chooses a source containing `authorityId`, `metadataUrl`, `targetsUrl`
and a `bootstrapRootDigest`. It independently obtains and approves those exact
bootstrap root bytes. URLs use HTTPS; explicit IPv4 loopback HTTP is available
for disposable qualification. Credentials, query strings and fragments in source
URLs refuse.

```ts
import { bootstrapCatalogCache, readCatalog } from "@extension-foundation/node-catalog";

bootstrapCatalogCache(source, metadataDirectory, approvedRootBytes);
const facts = await readCatalog({
  source,
  metadataDirectory,
  targetDirectory,
  now: () => new Date(),
}, acceptedCheckpoint);
```

All values in this example are Host-owned inputs. Bootstrap checks the root
digest and requires an empty metadata directory. It records the initial root and
authority binding exclusively; it cannot repair, reset or overwrite previously
accepted metadata. The Host must not invoke bootstrap as a response to a refresh
failure. The updater verifies the selected root and all subsequent metadata.

Each read creates a fresh updater and refreshes the selected authority. The
profile allows up to eight root rotations, no delegated targets, a five-second
fetch timeout and no fetch retries. Metadata and payload sizes are bounded.
Old and new root thresholds, metadata signatures, rollback protection, signed
target length and digest are checked by the official implementation. The reader
also hashes the exact bytes read from the resulting target file before handing
them to the portable payload validator.

## Strict offline import

`readCatalogBundle(options, directory, acceptedCheckpoint)` reads a protected
directory containing ordinary TUF repository files under `metadata/` and
`targets/`. It does not introduce a second signature or bundle protocol. Only
the byte transport changes; the same updater verifies roots, timestamp,
snapshot, targets and the selected catalog target.

The directory must include every intermediate root needed by the refresh. File
names, regular-file identity, sizes and root counts are bounded. Signed target
files use their SHA-256 prefix and the `catalog.json` target name.

Every import reads signed `timestamp.json` from the directory and applies the
standard TUF refresh checks. The updater may reuse previously verified snapshot
and targets metadata when still valid, and a cached target matching the selected
signed descriptor. It need not read their unused copies in the import directory.
Each file required from the directory must be present and verify. The reader
rehashes and length-checks the returned target bytes, including cached bytes.
An import never skips refresh or falls back to the network. Temporary captured
transport files are removed after the updater consumes them.

**Expiry remains strict online and offline.** TUF metadata uses the updater's
actual wall clock; the upstream public API has no injected clock. Catalog
payload validity uses `options.now()`. At its expiry instant a payload refuses,
even if its signatures and the separately timed TUF metadata are valid. There
is no offline grace interval or flag that disables expiration. The Host must
supply a trustworthy payload clock and maintain the system clock used by TUF.

## Custody and failure ownership

The Host protects and serializes metadata, target and import directories and
persists its accepted catalog checkpoint separately. It owns process exclusion,
clock policy, disk permissions, backup, restore and recovery. These functions
do not provide crash-atomic multi-file persistence, a concurrent writer lock,
production key custody or a disaster-recovery policy.

An interrupted publication can retain newer accepted TUF metadata. Repair the
publisher's ordinary missing files and refresh through that preserved state;
never delete the cache to accept older metadata. Wrong authority, bootstrap,
checkpoint, signature, expiry and target bytes cannot become a fallback to a
different source. `CatalogRefusal.reason` describes bounded admission failures;
the caller also handles ordinary filesystem failures without treating them as
successful discovery.

After a read, the Host still verifies the immutable OCI artifact, obtains
captured inert release metadata for planning and enforces current authority at
evaluation and each protected effect. Catalog signatures never grant runtime
permissions or replace artifact publisher trust.

## Local archives and qualification

Released versions install from npm by name. To test unreleased source, build
with the pinned repository tooling and pack both packages. A cold consumer
supplies the exact `catalog` archive for the Node adapter's exact `catalog`
dependency; the qualification uses an explicit package-manager override
to that same archive and verifies its integrity and the complete reviewed
registry dependency graph. It never substitutes repository source for an
installed package.

The [local archive installation recipe](../README.md#install-local-archives-in-a-disposable-consumer)
provides a complete disposable consumer manifest and pnpm override for this
pair. Keep that explicit override when reproducing outside the workspace.

```sh
pnpm --dir packages/catalog build
pnpm --dir packages/node-catalog check
pnpm qualification:catalog-packed:check
```

The [campaign](../../tests/qualification/catalog/packed.qualification.ts) runs
the real signed repository and signed-directory cases through installed public
declarations and code, including threshold rotation, revoked keys, tampering,
expiry, interrupted publication and fresh-process checkpoint recovery. Node 24
uses the exact archives produced and tested on Node 26. The package's strict
build includes the official `@types/retry` build dependency required by the
upstream TUF declarations; it does not suppress declaration checking.
