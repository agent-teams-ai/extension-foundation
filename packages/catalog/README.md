# Catalog facts and authority routing

`@extension-foundation/catalog` is a private `0.0.0` ordinary library under
[ADR-0017](../../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md).
It owns bounded catalog payload validation, deterministic authority routing,
checkpoint comparison and release discovery. Its compiled ESM and declarations
have no runtime dependencies, Node imports, TUF types or product domain model.

Import the package root. Its export map closes implementation paths. A catalog
listing is discovery data: artifact verification, dependency planning, current
Host grants, installation and live updates retain their separate owners.

## Select one authority

```ts
import { createCatalogRouter, resolveCatalogRelease } from "@extension-foundation/catalog";
import { readCatalog } from "@extension-foundation/node-catalog";

const router = createCatalogRouter({
  sources: [selectedSource],
  exact: [],
  namespaces: [{ namespacePath: ["namespace.tools"], authorityId: selectedSource.authorityId }],
});

const discovered = await resolveCatalogRelease(router, {
  extensionId: "extension.review", namespacePath: ["namespace.tools"],
}, source => readCatalog({ ...protectedReaderOptions, source }, acceptedCheckpoint));
```

The consuming Host supplies `selectedSource`, protected reader directories,
clock and accepted checkpoint. Exact extension identity takes precedence over
the longest matching immutable namespace path, then an explicitly configured
default. Duplicate exact or namespace assignments refuse. After selection, a
failure never tries another authority or combines mutable names across sources.
Routes are captured when the router is created; later changes to input arrays
cannot change its selection.

## Admit an already verified payload

`parseCatalogSnapshot(bytes, authorityId, contentDigest, previous, now)` validates
the exact schema-1 catalog bytes obtained by the separate trust adapter. It does
not verify signatures or compute the supplied content digest. Only the Node TUF
adapter, or another independently qualified trust owner, may establish those
facts for a consuming Host.

The closed payload contains `schemaVersion`, `authorityId`, positive integer
`version`, canonical UTC `createdAt` and `expiresAt`, and `releases`. A release
contains `extensionId`, `namespacePath`, `publisherId`, `releaseVersion`,
`repository`, immutable SHA-256 `digest` and `status`. The representation uses
canonical key order and the admitted ASCII field grammars. Duplicate JSON keys,
unknown fields, alternate escaping, a byte-order mark and extra whitespace
refuse. This is the selected catalog schema, not a general JSON canonicalizer.

| Bound or condition | Behavior |
| --- | --- |
| Catalog bytes | At most 65,536 |
| Releases in one snapshot | At most 128; one selected release per extension identity |
| Namespace path | One to eight unique immutable identities |
| Router sources / exact / namespace assignments | At most 32 / 256 / 256 |
| Snapshot validity | `createdAt <= now < expiresAt`; no expiry grace |
| Earlier catalog version | `catalog-rollback` |
| Same version with different digest | `catalog-equivocation` |
| Foreign or malformed previous checkpoint | `wrong-checkpoint` |
| Yanked, quarantined or revoked selected release | Refusal before artifact delegation |

`selectCatalogRelease` requires the exact namespace path and extension identity.
An active or deprecated release can provide discovery facts; deprecated status
remains visible to the caller. Semantic version constraints and compatible
artifact selection belong to the separate artifact planner.

Successful facts, nested release paths and checkpoints are detached and frozen.
`CatalogRefusal.reason` carries the refusal category. The caller protects and
persists accepted checkpoints, refreshes facts before a later use, and owns
cache serialization, backup and recovery. Reading facts does not create a
continuous validity lease.

## Build and verify

```sh
pnpm --dir packages/catalog check
pnpm --dir packages/catalog pack --pack-destination /absolute/artifacts
pnpm qualification:catalog-packed:check
```

The [archive campaign](../../tests/qualification/catalog/packed.qualification.ts)
installs the portable archive into an independent project with no runtime
dependencies and compiles its public declarations with `types: []`. A separate
consumer installs both catalog packages and runs the actual signed TUF
qualification, including strict offline expiry and process restart. The
[joined Host](../../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts)
connects discovery, captured artifact metadata, planning and authorized effects
through independently installed package roots. These are disposable consumers;
no real product or catalog service is integrated.
