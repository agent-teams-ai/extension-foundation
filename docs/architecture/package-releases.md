---
id: architecture.package-releases
type: architecture
status: accepted
owner: architecture
summary: How the five Extension Foundation libraries are versioned, released to npm, installed, updated and migrated, with the verified compatible set.
related:
  - ADR-0020
code_anchors:
  - enforcement: required
    pattern: architecture/tooling/npm-release/prepare.ts
  - enforcement: required
    pattern: architecture/tooling/npm-release/release-manifest.ts
  - enforcement: required
    pattern: architecture/foundation/public-api-compatibility.yaml
---

# Package releases

<!-- cspell:words ltrimstr -->

## Purpose

[ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
publishes five ordinary libraries to public npm and
[ADR-0033](../decisions/0033-intermediate-public-release-of-host-and-kit.md) adds
the shared plugin Host and the author Kit in the intermediate `0.3.0` release.
This page is the permanent guide for using and releasing them: install, update,
migrate, the verified compatible set and the maintainer runbook.

| Package | Use it for | Guide |
| --- | --- | --- |
| `@extension-foundation/core` | Owner-defined contribution contracts and matching | [core](../../packages/core/README.md) |
| `@extension-foundation/node-artifact` | Digest-pinned OCI retrieval, Cosign verification, captured ESM and Wasm | [node-artifact](../../packages/node-artifact/README.md) |
| `@extension-foundation/catalog` | Portable catalog routing, candidate windows and release selection | [catalog](../../packages/catalog/README.md) |
| `@extension-foundation/node-catalog` | Strict TUF catalog reads for Node | [node-catalog](../../packages/node-catalog/README.md) |
| `@extension-foundation/artifact-planner` | Exact dependency plans through the bundled WebAssembly solver | [artifact-planner](../../packages/artifact-planner/README.md) |
| `@extension-foundation/host` | Shared plugin Host: installations, calls, actions, access | [host](../../packages/host/README.md) |
| `@extension-foundation/kit` | Author kit: create, check, pack and try a plugin | [kit](../../packages/kit/README.md) |

## Boundaries

These are ordinary libraries on `0.x`. They are not a public plugin SPI, a
production extension Host, product authorization or containment. The Host keeps
admission, effect authority, state, process lifetime and recovery. Stable
contracts and `1.0` need a later decision. The Host and Kit are published as an
intermediate release ([ADR-0033](../decisions/0033-intermediate-public-release-of-host-and-kit.md))
so a consumer project can install and use plugins; the fixture qualification of
ADR-0028 continues as evidence, not as a publication gate.

## Install

The packages are ESM-only with explicit exports. Install them with an exact
version saved in your manifest:

```sh
npm install --save-exact @extension-foundation/core
pnpm add --save-exact @extension-foundation/catalog @extension-foundation/node-catalog
npm install --save-exact @extension-foundation/core@0.3.0 @extension-foundation/host@0.3.0
npm install --save-dev --save-exact @extension-foundation/kit@0.3.0
```

[The consumer project guide](consumer-project.md) shows the whole flow from an empty
project to a packed plugin tried in a disposable Host.

`node-catalog` depends on the `catalog` version released with it, so install
and update them together.
The planner ships its solver as a package export; read it explicitly:

```ts
import { readFile } from "node:fs/promises";
import { createArtifactPlanner } from "@extension-foundation/artifact-planner";

const solver = Uint8Array.from(await readFile(new URL(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm"))));
const planner = await createArtifactPlanner(solver);
```

Pin exact versions: on `0.x` a minor release may break the API.

## Verified compatible set

The table below is the last verified cohort, published as `0.2.0` and `0.1.0`.
Its archives were admitted from the
[package run](https://github.com/agent-teams-ai/extension-foundation/actions/runs/51722922231)
of version commit `7fbf60c1`, rebuilt byte for byte by the
[package run](https://github.com/agent-teams-ai/extension-foundation/actions/runs/51730168549)
of release commit `d05149a0`, published by the
[release run](https://github.com/agent-teams-ai/extension-foundation/actions/runs/51733552474)
and verified by a clean registry install. Version `0.3.0` is the first common
version of all seven packages, including the Host and the Kit; its release run
records the registry readback and clean install that verify it. Other profiles
are not verified, even inside the declared engine range.

| Component | Verified version | How |
| --- | --- | --- |
| Core, node-artifact, artifact-planner | `0.2.0` | Exact archive qualification, registry readback and clean install |
| Catalog, node-catalog | `0.1.0` | Unchanged since the first release |
| Node.js | `26.12.1` | All five packages, every packed qualification |
| Node.js | `24.22.3` | Catalog, node-catalog, planner (Node only), node-artifact native, staging, packed and Wasm journeys, core inside the author journey |
| Node.js, other versions in `>=24.22.3 <25 \|\| >=26.12.1 <27` | not verified | Declared engine range only |
| Chromium | `158.0.8127.88` | Planner, portable core/catalog and the separate durable browser consumer |
| Other browsers | not verified | |
| TypeScript (consumer type checking) | `7.0.2` | NodeNext in qualification; NodeNext and Bundler in the registry check |
| TypeScript 5.x and 6.x | not verified | |
| Operating system for `node-artifact` verifiers | Linux x64 | The verifier refuses other platforms |
| Operating system for the other four packages | Linux x64 for installed archives | Package tests from source also pass on macOS 15 and Windows 2025 with Node `26.12.1`; installed archives there are not verified |
| ORAS / Cosign for `node-artifact` | `1.4.0` / `3.1.6` | Exact executable digests; other versions are refused |
| `semver` (planner dependency) | `7.8.5` | Exact runtime dependency |
| `tuf-js` (node-catalog dependency) | `6.0.3` | Exact runtime dependency |
| `es-module-lexer` (node-artifact dependency) | `3.0.5` | Exact runtime dependency |
| `@get-modular/core`, `@get-modular/assembly` | `0.8.0` | Composed review TEST Host; EF packages do not depend on them |
| `@get-modular/effect`, `effect` | `0.1.2`, `4.1.4` | Same TEST Host; `effect` `4.2.x` not verified |
| `live-module-updates` | `0.2.0` retained archive (`sha256:2f1120f0...`) | Same TEST Host; this version is not on npm |
| `live-module-updates` | `0.4.0` retained archive | Separate editable project and PostgreSQL TEST profile; not a registry-install claim |
| `live-module-updates`, GM Core/Assembly, GM Resources | `0.5.0`, `0.8.0`, `0.2.2` | Separate trusted durable browser TEST profile; best-effort persistence, finite cooperative work |
| `live-module-updates` `0.3.x`, `0.4.x` from npm | not verified | |

The [accepted private source qualification](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49411458408)
includes the browser join and the independent author kit. See the exact
[browser cohort](../../fixtures/packaged-browser/cohort.json) and
[project kit profile](../../tests/fixtures/packaged-artifact/project-kit-profile.ts).
Do not mix these three LMU profiles or infer production support from them.
Refresh the verified set from the actual qualification and registry readback
before reporting release completion.

## Update

1. Read the package `CHANGELOG.md` for every version between yours and the
   target. A minor version on `0.x` may contain breaking changes; each one has
   a migration section.
2. Update the packages that you use to the versions in the verified set above.
3. Run your type check and tests; the changelog names any refusal codes that
   changed.

## Migrate between versions

From `0.1.0` to `0.2.0`, core, node-artifact and artifact-planner have breaking
changes. Follow their changelogs and the
[point compatibility migration guide](point-compatibility-migration.md).

Before `0.1.0` no version was publicly released. Consumers of private workflow
archives must nevertheless recompile against a published artifact;
older `0.0.0` archives were not interchangeable. In particular:

- Owner predicates are receiver-free; bind receiver-dependent methods or use
  a closure. The serialized contribution carrier and its revision do not
  change merely because a library is released.
- Admitted payloads are recursively readonly snapshots. Keep edits in the
  author-owned input or construct an explicit editable copy. Match once and
  use `contributionsForBinding` for exact typed selection. Use
  `PointContributionFor<Point>` to derive authored input from a literal owner
  descriptor; this type does not authorize a grant or executable effect.
- For schema-2 refusal, narrow the result: single-entry failures carry the
  frozen `contribution` identity; batch failures have none. Update consumers
  that assumed every failure had the old reason-only shape. Schema-1 failures
  retain their reason-only result. See the [core guide](../../packages/core/README.md).
- `node-artifact` exports the already referenced `ArtifactIdentityFacts` type.
  Update exact pins together as appropriate and repeat the consumer's own
  type checks and semantic acceptance.

There is no automatic stored-data or schema migration implied by the package
version. The individual owner still selects any compatibility transition.

Every later breaking change describes its migration in its changeset, so it
lands in `CHANGELOG.md`. Use this template:

```md
**Breaking:** <what changed, one sentence>.

Why it is better: <the problem the old form caused>.

Migrate:

1. <exact old call or type> becomes <exact new call or type>.
2. <data, cache or checkpoint step, or "No stored data changes.">

Refusal codes: <added, removed or renamed codes, or "unchanged">.
```

## Structure

| Concern | Owner |
| --- | --- |
| Intended version bumps | `.changeset/*.md`, Changesets `3.2.0` |
| Versions, changelogs, released API baselines | `pnpm release:version` only |
| API compatibility | Foundation `package.public-api-compatibility`, [config](../../architecture/foundation/public-api-compatibility.yaml), baselines in `architecture/public-api/` |
| Baseline and changelog edits outside a release | Refused by [release-owned-files.ts](../../architecture/checks/release-owned-files.ts) in pull-request CI; the first baseline of a package is admitted once, because it records the API the published version already ships |
| Package identity (`0.x`, license, repository, engines, publishConfig) | [Topology check](../../architecture/checks/package-topology.mjs) |
| Packed archives and `release.json` | Job `pack` of Package conformance, [pack.ts](../../architecture/tooling/npm-release/pack.ts); the tests install these bytes |
| Rebuild comparison and release decision | [prepare.ts](../../architecture/tooling/npm-release/prepare.ts) and [record.ts](../../architecture/tooling/npm-release/record.ts) |
| Recorded bytes | GitHub Release `v<version>`, created by `npm release` before the first upload |
| Registry writes, readback and `latest` | The organization's reviewed `npm-publish.yml`, called by [npm-release.yml](../../.github/workflows/npm-release.yml) |
| Clean install from npm and consumer run | [verify-registry.ts](../../architecture/tooling/npm-release/verify-registry.ts) with [registry-consumer.ts](../../architecture/tooling/npm-release/registry-consumer.ts) |

## Operational implications

All released packages share one version ([ADR-0027](../decisions/0027-release-platform-packages-from-checked-archives.md)),
and the first common version is `0.3.0`.

### Release a new version

1. Each change that should ship adds a changeset: `pnpm changeset`. A breaking
   change is a `minor` bump and its text follows the migration template.
   Any change to a package's archive bytes needs one, a documentation change
   included, because a published version never changes. Without it the next
   release reports the package as an unreleased change and waits. Keep
   changesets for private packages with versioning disabled separate from
   changesets for released packages.
2. When changesets reach `main`, the `release version` workflow runs
   `pnpm release:version` (build, `changeset version`, API baseline promotion).
   A version delta produces a commit on `changeset-release/<main commit>`.
   A queue of private-only changesets remains pending. A maintainer can run
   the same version command on a local branch. Publication uses step 4.
3. Fetch that branch and push it under your own name, for example
   `git push origin FETCH_HEAD:refs/heads/release/<name>`, because a push made by
   Actions starts no workflows. Open the pull request and merge it after review.
   Delete the generated branch and any older `changeset-release/*` branches.
4. `npm release` starts when both `CI` and `Package conformance` have succeeded
   for the main commit. It rebuilds the packages on a clean machine, requires
   the bytes to equal the tested archives, records them in the pre-release
   `v<version>`, publishes them under a candidate tag, verifies the registry
   bytes and a clean install, promotes `latest` and then removes the
   pre-release mark. A main commit that changed package bytes without new
   versions is reported in the run summary and publishes nothing.

### Retry a release

Start `npm release` again with a new manual run on the same `main` commit, never
by rerunning jobs. It takes the archives from the GitHub Release, checks each
against its `release.json`, builds only for comparison and publishes the missing
packages. An asset of a release is never replaced. If `main` has moved, the
recorded release of another commit ends with "nothing to release" only when
every version is already published and `latest`; otherwise bump the version.

### First version of a new package

`0.3.0` is the first version of `@extension-foundation/host` and
`@extension-foundation/kit`. npm needs a package to exist before a Trusted
Publisher can be configured, so these two identities take the bootstrap below
while the five existing packages publish through the trusted workflow.

1. The owner creates the `extension-foundation` npm organization once
   (done on 2026-12-13). The repository's `npm` environment allows deployments
   only from `main`; keep it that way, because the Trusted Publisher trusts that
   environment.
2. Run `npm release` manually on `main`. Its prepare job uploads the
   `npm-release-<run>-<attempt>` artifact and stops at the bootstrap message.
3. Download it and check each archive against the `sha256` in its
   `release.json`, which the job compared with the tested archives:

   ```sh
   jq -r '.packages[] | "\(.sha256)  \(.file)"' release.json | shasum -a 256 -c -
   ```

4. The owner publishes each new package once from that archive, with an
   interactive npm login, for example
   `npm publish ./extension-foundation-catalog-0.3.0.tgz --access public --tag bootstrap --provenance=false --ignore-scripts`.
   Publish `core`, `catalog` and `node-artifact` before the packages that depend on
   them; publish `host` and `kit` in the same pass. npm may also point `latest` at
   the new version, so finish step 6 right away.
5. For every package, configure the Trusted Publisher in its npm package settings:
   organization `agent-teams-ai`, repository `extension-foundation`, workflow
   `npm-release.yml`, environment `npm`, with publish and dist-tag permissions.
6. Run `npm release` manually again. It reconciles the existing versions,
   verifies the registry bytes and the clean install, and promotes `latest`.

npm expires a new Trusted Publisher configuration that has no successful
publication within two days. If the next release comes later, recreate the
configuration just before it.

### After a half-finished publication

The shared publisher refuses to upload packages listed in the earlier upload
intent. Only the owner repairs this, never an agent and never our workflow:

1. The failed run has ended and nothing is running.
2. For each package in `absent` of the intent, `npm view <name>@<version>` says
   it does not exist, checked again after 30 minutes. If it exists, do not
   delete the intent: start the workflow again and it reconciles that package.
3. Save `intent.json` and the two answers as a comment in the release pull
   request.
4. Delete this one `npm-upload-intent` artifact and start the workflow on the
   same `main` commit.

If `main` has moved, release the next version instead, but still remove the old
intent by steps 1 to 4: an intent expires after 90 days and the publisher then
refuses every publication until it is gone.

### Failure behavior

- A rebuild that differs from the tested archives, or a release asset that does
  not match its `release.json`, stops the release before any registry write. A
  version already on npm with other bytes is an unreleased change: the automatic
  run publishes nothing and a manual run fails. One case differs: when the
  GitHub Release of that version was recorded for another commit and every
  version is already published and `latest`, any run, manual included, succeeds
  with "nothing to release".
- A package whose peer is an exact version, or whose `react` peer is not
  `>=19.0.0 <20`, is packed and tested but never published: `npm release` fails
  in its prepare step, before the GitHub Release and the upload.
- A later attempt of the same run cannot upload an absent version. A fresh
  dispatch does not authorize replay of an uncertain upload.
- If `main` moves during a release, the publisher stops further registry writes.
  The next release covers the new commit.
- For an automated release, a consumer failure stops promotion of its candidate
  to `latest`. Fix forward with a new version; npm versions are immutable.
- For the first interactive bootstrap, npm may already have assigned `latest`
  before the consumer check. If bootstrap stops at any point before that check
  passes, including a failed or uncertain upload or preparation, stop further
  release writes and inspect `npm dist-tag ls <package>` for every package in
  the release, including one whose upload outcome is uncertain; record missing
  packages separately. If `latest` points to a version in the unverified
  bootstrap set, remove that tag with `npm dist-tag rm <package> latest`, then
  read the tags again to verify the result. Coordinate other publishers before
  changing a tag; leave a confirmed good `latest` untouched. Removing the tag
  does not remove the immutable version or prevent explicit installation. Fix
  forward with a new version and complete the registry consumer check before
  promoting it.
- An uncertain bootstrap upload is not settled by a missing package or a
  timeout: registry publication can become visible later. Keep the attempt in
  operator reconciliation, do not replay it, and periodically recheck the exact
  version and its tags until the registry confirms the version and its bytes,
  or authoritative provider evidence establishes that no upload can occur.
  Remove an unverified `latest` whenever it appears, as above. Until the outcome
  settles, a delayed tag can briefly expose the version to default installs;
  an absence observed once cannot rule that out.

## Tooling adoption

Foundation 4.4.0 offers more capabilities than this repository turns on. Each one
that is not used has one reason:

- Docs Protocol stays at `0.7.1` and `0.8.0`: the organization admits its
  versions only through reviewed cohorts, and the newer ones are not admitted here.
- `quality.suppression-governance`: adopted for `packages/*/src` and
  `architecture`, without waivers. Tests and fixtures are outside on purpose,
  because negative type probes need `@ts-expect-error`. A new package adds its
  `src` folder to the governed roots.
- `quality.source-coverage`: not adopted, lint does not cover all packages yet.
- `repository.ci-workflow`: not adopted, the workflows carry release and
  qualification jobs that the generated cadence does not own.
- `quality.gate-runner`: not adopted, the `check` scripts in `package.json`
  already order the gates.
- `repository.security-baseline`: not adopted, it requires a dependency review
  workflow and an SBOM workflow that this repository does not have.

## Related decisions

- [ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
  selects public npm releases and this mechanism.
- [ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
  and [ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md)
  own the packages and their admission evidence.
- [OD-003](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md)
  keeps the public plugin SPI and production Host choices open.
