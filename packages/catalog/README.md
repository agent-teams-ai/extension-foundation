# Catalog facts and authority routing

`@extension-foundation/catalog` is a provisional `0.x` ordinary library under
[ADR-0017](../../docs/decisions/0017-private-catalog-and-artifact-planner-packages.md),
published to npm under
[ADR-0020](../../docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
(`npm install --save-exact @extension-foundation/catalog@0.1.0`; see the
[package releases guide](../../docs/architecture/package-releases.md)).
The schema-2 candidate profile is the scoped extension in
[ADR-0018](../../docs/decisions/0018-signed-bounded-catalog-candidates.md).
It owns bounded catalog payload validation, deterministic authority routing,
checkpoint comparison and finite candidate discovery. Its compiled ESM and declarations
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
  releaseVersion: "1.0.0",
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
the exact schema-2 catalog bytes obtained by the separate trust adapter. It does
not verify signatures or compute the supplied content digest. Only the Node TUF
adapter, or another independently qualified trust owner, may establish those
facts for a consuming Host.

The closed payload contains `schemaVersion`, `authorityId`, positive integer
`version`, canonical UTC `createdAt` and `expiresAt`, `releases` and `window`. A release
contains `extensionId`, `namespacePath`, `publisherId`, `releaseVersion`,
`repository`, immutable SHA-256 `digest` and `status`. The representation uses
canonical key order and the admitted ASCII field grammars. Duplicate JSON keys,
unknown fields, alternate escaping, a byte-order mark and extra whitespace
refuse. These canonical encoding rules apply only to the selected catalog schema.

The signed window has an immutable `id`, one artifact `target`, a boolean
`complete` assertion and `plugins`: covered queries with exact `extensionId`
and `namespacePath`. Each covered identity appears once, even when it has no
release candidates. All versions of that identity share its declared namespace.
Completeness describes this finite window; it does not claim every release ever
published. An incomplete window is valid payload data but cannot be acquired as
a complete planning universe.

| Bound or condition | Behavior |
| --- | --- |
| Catalog bytes | At most 65,536 |
| Releases in one snapshot | At most 128; unique `(extensionId, releaseVersion)` pairs |
| Covered identities in one window | At most 128; one exact namespace per identity |
| Namespace path | One to eight unique immutable identities |
| Router sources / exact / namespace assignments | At most 32 / 256 / 256 |
| Snapshot validity | `createdAt <= now < expiresAt`; no expiry grace |
| Earlier catalog version | `catalog-rollback` |
| Same version with different digest | `catalog-equivocation` |
| Foreign or malformed previous checkpoint | `wrong-checkpoint` |
| Yanked, quarantined or revoked selected release | Refusal before artifact delegation |

`selectCatalogRelease` and `resolveCatalogRelease` require the exact namespace,
extension identity and release version. Neither infers a first or newest row.
An active or deprecated release can provide discovery facts; deprecated status
remains visible to the caller. Semantic version constraints and compatible
artifact selection belong to the separate artifact planner.

Successful facts, nested release paths and checkpoints are detached and frozen.
`CatalogRefusal.reason` carries the refusal category. The caller protects and
persists accepted checkpoints, refreshes facts before a later use, and owns
cache serialization, backup and recovery. Reading facts does not create a
continuous validity lease.

## Capture a complete candidate universe

```ts
import {
  assertCatalogCandidateCaptures, resolveCatalogCandidates,
} from "@extension-foundation/catalog";

const candidates = await resolveCatalogCandidates(router, {
  extensionId: "extension.review", namespacePath: ["namespace.tools"],
  target: requestedTarget,
}, source => readCatalog({ ...protectedReaderOptions, source }, acceptedCheckpoint));

assertCatalogCandidateCaptures(candidates, captures.map(item => ({
  artifact: item.artifact.facts,
  release: item.release,
})), requestedScope);
```

The Host supplies `captures`: every eligible artifact acquired through its
existing verifier, together with the release manifest decoded from that same
artifact's captured inert bytes. Capture all eligible versions before planning,
including candidates the solver will ultimately reject. Artifact acquisition or
trust failure stops the operation; it cannot silently shrink the universe.

The resolver snapshots the anchor query and requested target before reading one
selected authority. Every covered query, including an empty set, must route to
that authority. It separately checks the anchor's exact namespace and signed
target. Wrong authority, namespace or target refuses without fallback. A signed
`complete: false` window refuses with `input-incomplete` before acquisition.

`eligible` retains active and deprecated rows; `excluded` retains yanked,
quarantined and revoked rows with their typed refusal reasons. Excluding every
version does not erase a covered identity. Missing demanded coverage remains
incomplete planner input. A demanded covered identity with no eligible versions
is unsatisfiable, while an unrelated empty identity need not affect the plan.

The structural assertion compares the full eligible set bijectively against
artifact and parsed release identities. It binds publisher, repository, digest,
target, plugin and version, and compares artifact scope with the Host request.
Missing captures refuse with `input-incomplete`; extra, duplicated or mismatched
captures refuse with `artifact-metadata-mismatch`. This comparison does not
verify signatures, create verified artifact objects or grant execution.

Retain the returned `source`, `facts` and `window`. Supply the planner's snapshot
from `facts.checkpoint.contentDigest`, window from `window.id`, target from
`window.target`, completeness from `window.complete`, and covered identities
from `window.plugins`. The Host owns roots, scope, policy and resource limits.
Candidate order can change between separately signed snapshots; their snapshot
digests and resulting plan identities remain distinct.

## Private schema migration

There is one current reader. Schema 1 is rejected; the qualified former reader
rejects schema 2. The application schema version is separate from catalog and
TUF metadata versions. Replacing the private writer/reader cohort preserves the
approved bootstrap, existing metadata cache and accepted catalog checkpoint.
Schema 2 at the same catalog version is equivocation even if TUF metadata has
advanced. A subsequent catalog version can be accepted through the retained
trust state. Resetting that state is not a migration.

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
[migration consumer](../../tests/qualification/catalog/migration.ts) installs
the retained schema-1 catalog pair with its recorded source and SHA-256
provenance, obtains an actual signed checkpoint, and shares that original trust
state with the new installed pair. Both schema incompatibilities and the
same-version equivocation refusal are exercised in fresh processes. The
[joined Host](../../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts)
connects discovery, captured artifact metadata, planning and authorized effects
through independently installed package roots. These are disposable consumers;
no real product or catalog service is integrated.
