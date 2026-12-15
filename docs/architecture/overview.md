---
id: architecture.overview
type: architecture
status: accepted
owner: architecture
summary: Defines the product-neutral scope, ownership, and dependency direction of Extension Foundation.
code_anchors:
  - enforcement: required
    pattern: architecture/package-catalog.json
  - enforcement: required
    pattern: architecture/foundation/scaffolding.yaml
  - enforcement: required
    pattern: architecture/checks/package-topology.mjs
---

# Architecture Overview

Extension Foundation is a product-neutral technical library and tooling
repository. It is not a product control plane, marketplace, domain model, or
global plugin host.

```mermaid
flowchart LR
    Product["Orchestrator / AR / Frontend"] --> Port["Consumer-owned extension port"]
    Port --> Host["Product-owned extension host"]
    Host --> Foundation["Extension Foundation primitives"]
    Product --> Modular["Get Modular composition plan"]
    Modular -. no core dependency .- Foundation
    Foundation --> OCI["OCI Distribution adapter"]
    OCI --> GHCR["GHCR"]
    OCI --> Harbor["Harbor"]
    Product --> Source["CatalogSource port"]
    Source --> Catalog["Authoritative catalog service"]
    Catalog --> Postgres["PostgreSQL canonical state"]
    Catalog --> Snapshot["Signed immutable snapshot"]
    Catalog --> Search["Derived search index"]
    Catalog --> Ref["Digest-pinned artifact reference"]
    Ref --> Host
```

## Ownership

Extension Foundation may own:

- manifest, package, capability-request, and permission-request schemas;
- extension, publisher, artifact, installation, and extension-artifact
  generation identities;
- extension artifact and host-protocol lifecycle primitives and compatibility
  negotiation;
- extension artifact installation-profile and lock-file schemas;
- OCI artifact resolution and registry conformance fixtures;
- signature, provenance, digest, and revocation verification primitives;
- shared extension artifact, trust, distribution, isolation, and host-protocol
  test kits and AI-readable diagnostics.

Extension Foundation does not own:

- Orchestrator teams, work, runs, messages, policies, or workflows;
- Agent Runtime sessions, operations, custody, sandbox policy, or provider
  execution;
- Frontend layout, commands, views, routing, or application state;
- Platform tenants, memberships, entitlements, placements, or managed rollout;
- neutral module declaration grammar, dependency graph compilation, canonical
  plans, plan digests, or composition diagnostics, which belong to
  [`get-modular`](https://github.com/agent-teams-ai/get-modular);
- product desired-profile revisions and candidate or runtime generation
  identities;
- a universal service locator, aggregate repository, or shared product database.

## Dependency Direction

Products depend on released Foundation contracts. Foundation never imports a
product. Product-specific SPI remains physically located in the consuming
product and maps to Foundation lifecycle primitives only at composition and host
boundaries.

Get Modular is a separate product-neutral composition core. Neither neutral
repository imports the other. A product-owned adapter may translate verified
extension contributions into inert Get Modular declarations, while executable
loading, authorization, lifecycle, readiness, routing, and recovery remain in
the product host. The accepted extraction boundary is
[ADR-0015](../decisions/0015-authorize-get-modular-semantic-extraction.md).
Extension, artifact, installation, contribution, Get Modular implementation,
and product capability identities remain distinct; only the product adapter
records an explicit mapping between applicable identities.

The organization owns the immutable Feature Module Standard. Each adopting
repository maps that standard to its exact feature layout and checks. This
repository's [local profile](feature-module-standard-profile.md) pins that
authority, preserves the existing package policy and records the current
pre-production scope. Product-specific composition profiles remain
product-owned; Foundation contracts and tooling must not redefine them.

Full DDD belongs inside products where business invariants exist. This
repository uses domain modelling only for real extension lifecycle and trust
semantics; adapters, schema codecs, and OCI clients do not receive artificial
aggregates.

## Package Admission

The package catalog is closed to the five exact `0.x` ordinary libraries owned
by [ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
and the scoped additions in
[ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md).
[ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
selects publication of exactly their admitted archives to npm; at release
preparation on 2026-12-15, bootstrap and registry verification were pending. The
[package releases guide](package-releases.md) owns versions, install and update.
The [package index](../../packages/README.md) names their public roots and
guides. Every additional package requires an effective accepted ADR binding
its exact ID, name, path and feature names. A package is admitted in one
reviewed change that adds its catalog entry,
deterministic scaffold plan and output, value-level `src/features/<feature>/`
implementation, explicit feature entrypoint, and executable structural evidence
under `test/features/<feature>/`. The same change must include a versioned
`architecture/package-admissions/<encoded-package-id>.json` record that binds
the accepted extraction decision, one explicit package-admission basis retained
by ADR-0015 from superseded ADR-0013, exact source commits, conformance results,
implementation identities, and digest-bearing evidence references. A
second-consumer basis requires two real consumer identities. A public-SPI basis
requires two independently authored implementation identities. Independent
replacement/release or
deployment/isolation lifecycles may justify a package with one evidence record;
they do not imply that its exports are a public extension SPI. Repository
identities are canonical lowercase `owner/repository` values and reject
transport/path aliases such as `.git` or trailing dots. Local evidence paths
must remain under `docs/` and use exactly one digest fragment. External HTTPS
locations are compared by their canonical URL, and independent evidence records
must have distinct SHA-256 locations and digests; aliases, one location with
conflicting claimed digests, or mirrors of the same bytes cannot satisfy a gate
twice.

Structural checks prove topology and evidence syntax, not business completeness
or the referenced evidence bytes. The existing authenticated admission verifier
separately resolves stable provider repository identities, verifies completed
conformance steps and hashes the actual evidence. Its package-specific proof
binds the source inputs, conformance implementation and retained archive; stale
or absent proof fails admission. Package admission cannot transfer neutral module
declaration, binding, graph, plan, digest, or diagnostic ownership away from Get
Modular. It also does not authorize an extension SPI or production host. A
non-empty catalog therefore still requires a valid verifier result for each
package and its selected admission basis, including any claimed implementation
independence. Publication re-verifies the immutable receipt. The admitting ADR and
review evidence establish that the slice is semantically real. Reserving empty
packages or root-level
`domain`, `application`, `contracts`, or `adapters` directories is not allowed.

The accepted preparation route is narrower than admission. ADR-0017 permits
official scaffold preparation only while one of its three exact new identities
has a physically absent first record, retaining the original pair's valid
records. Present invalid records, changed ownership, orphan records and missing
original records still refuse. Full topology and publication continue to require
genuine admission evidence for every materialized package.

Feature-specific contracts and adapters stay inside their owning feature.
Only product-neutral contracts with an independent release lifecycle may
become package boundaries. Technology adapters become separate packages only
when they are independently replaced, released, or deployed.

Use the reviewable scaffolding sequence. The repository-owned adapter syncs a
private temporary and publishes it through a create-only hard link, so process
loss cannot leave a partial destination. Repeating the same digest is
idempotent; a different destination is never overwritten. The adapter rejects
traversal, symbolic-link ancestry, stale catalog identity, or operations outside
the cataloged package root:

```bash
pnpm architecture:scaffold:plan -- <intent-path> architecture/scaffolding-plans/<encoded-package-id>.json
pnpm architecture:scaffold:apply -- architecture/scaffolding-plans/<encoded-package-id>.json <printed-plan-digest>
pnpm architecture:scaffold:recover
pnpm architecture:check
```

The plan path is derived reversibly from the catalog package ID: dots become
`-dot-` and hyphens become `-dash-`. The reviewed plan remains committed as
immutable materialization evidence. Package scripts, root export map, and
`tsconfig` are validated against its generated operations. ADR-0017 additionally
admits the exact planner-local WASM build, asset export and compiler delta;
the original ordinary scaffold remains its provenance. That single-package
profile does not become a second generic Foundation recipe.

The generic scaffold creates a private internal package boundary, `tsconfig`,
and curated package entrypoint. This is not publication of a public extension
SPI. Before apply output can pass admission, the author must add the
package-specific feature implementation, its exact runtime and development
boundaries, its test evidence and the npm identity that ADR-0020 requires in the
same change. The package public
boundary may reach only declared feature entrypoints. Each feature has its own
runtime boundary, and its tests live outside the production build in a
development boundary. Cross-feature dependencies are explicit and deep imports
fail closed. The root export must reach each feature entrypoint, each feature
entrypoint must reach an exported value-level implementation, and executable
tests must make an assertion over a runtime value imported from the owning
feature entrypoint. Unreachable files, private placeholder declarations, and
no-op tests are not admission evidence.

Package ownership is a bijection: every catalog entry requires one effective
accepted ADR declaration, and every package declaration in an effective
accepted ADR requires one exact catalog entry. Either side drifting alone fails
CI.

Each package keeps the governed clean, typecheck, build, test, check, and
prepack scripts and cannot add implicit lifecycle hooks. Its source-only
TypeScript inputs, cache, declarations, and build output remain package-local.
CI never skips package checks with `--if-present`. The libraries expose
their reviewed root `types` and `import` entrypoint; ADR-0017 additionally admits
only the planner's explicit `./solver.wasm` asset export. Private implementation
paths remain closed. After every build CI verifies regular artifacts under
`dist`, resolves the package self-reference to that exact root artifact, and
imports it in a separate Node
process. Tracked symbolic links, Git submodules, generated directory escapes,
and Git-discovery failure are rejected fail-closed.

Publishing an external extension SPI remains a separate decision and requires
the stable product owner, real product slice, independent implementations,
compatibility fixtures, negative tests, and conformance evidence defined by the
extension safety ADR. Internal package exports do not satisfy that gate.

The current filesystem adapter tests plan publication loss before and after its
create-only link plus every exposed apply fault point in a trusted single-writer
workspace. A crash either converges automatically or returns stable,
fail-closed manual-recovery evidence without overwriting files. Plan apply
additionally requires the digest printed during review. This repository does
not claim power-loss durability on every operating system until the shared
Foundation publishes that qualification evidence.

Until the shared source graph models JSX import-source directives, triple-slash
references, CommonJS loading, `createRequire`, runtime code generation,
computed property access, ambient `globalThis` or `process` access,
`process.getBuiltinModule`, and TypeScript path or project-reference edges,
package admission rejects those constructs fail-closed rather than silently
omitting them.

The accepted owner ADR classifies every package ownership entry as
`ordinary-library` or `foundation-module-semantics`. The latter binds a separate
accepted semantic-extraction decision and machine-verifiable evidence for two
independent consumers, implementations, and conformance roles. Admission and
publication gates are derived from the matching admission record, whose
classification must equal the immutable owner declaration. A package cannot
select the weaker route only by changing its admission record. The semantic
extraction ADR is separate from the package-owner ADR and must independently
resolve as effective and accepted. The executable evidence adapter receives a
request bound to package identity, the exact admission-record byte digest, and
the derived required gate; it returns a receipt with those same coordinates.
A bare boolean or receipt for another record or gate fails closed.

ADR-0015 reserves Get Modular composition semantics to the independent Get
Modular repository. The retained `foundation-module-semantics` admission class
cannot be used for declarations, bindings, graph compilation, canonical plans,
or plan digests owned there, and no package currently uses that class.

The Engineering Foundation owns the source-graph and scaffolding protocols.
This repository owns its package roles, catalog entries, allowed dependency
edges, feature names, and owner documents.

## Catalog State and Publication

Each writable catalog source owns one PostgreSQL canonical store. Signed
snapshots, search indexes, and OCI artifacts are derived or separately owned;
none can write back into catalog state. Federation selects one authority for an
extension route and does not merge records or fall back after an authority
failure.

The future `extension-catalog` owns Catalog Governance business behavior and
persistence. Foundation may provide portable source descriptors, snapshot
schemas, verification primitives, ports, and conformance fixtures without
becoming a catalog service or shared product database.
