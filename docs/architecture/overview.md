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

The package catalog holds the five exact `0.x` ordinary libraries owned
by [ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
and the scoped additions in
[ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md).
[ADR-0020](../decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
selects publication of exactly their admitted archives to npm; at release
preparation on 2026-12-15, bootstrap and registry verification were pending. The
[package releases guide](package-releases.md) owns versions, install and update.
The [package index](../../packages/README.md) names their public roots and
guides. Every additional package requires an effective accepted ADR binding
its exact ID, name and path, a line in `architecture/package-catalog.json` and in
`architecture/package-policy-catalog.json`, and its boundaries in
`architecture/foundation/source-dependencies.yaml`, as
[ADR-0027](../decisions/0027-release-platform-packages-from-checked-archives.md)
decides. The policy catalog lists the features and says whether the package is
released; an unreleased package is `private`.

Its `policy` selects the topology checks. A `library` package keeps the scaffolded
envelope described below. A `platform` package replaces the scaffold comparison,
single root export and per-feature entrypoint, implementation and test rules
with `types` and `import` exports into `dist/`, a one-to-one match between catalog
features and `src/features/<feature>/` folders, and feature, test, composition
and test-support boundaries. Both keep the identity, ADR, compiler output and
source analysis checks.

Structural checks prove topology, not business completeness. The admitting ADR
and review establish that the slice is semantically real. Registering a package
cannot transfer neutral module declaration, binding, graph, plan, digest, or
diagnostic ownership away from Get Modular. It also does not authorize an
extension SPI or production host. Reserving empty packages or root-level
`domain`, `application`, `contracts`, or `adapters` directories is not allowed.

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

The generic scaffold, required only for `library` packages, creates a private internal package boundary, `tsconfig`,
and curated package entrypoint. This is not publication of a public extension
SPI. Before apply output can pass the topology check, the author must add the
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
no-op tests are not implementation evidence.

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
the topology check rejects those constructs fail-closed rather than silently
omitting them.

The accepted owner ADR classifies every package ownership entry as
`ordinary-library` or `foundation-module-semantics`. The latter needs a separate
accepted semantic-extraction decision with evidence for two independent
consumers, implementations, and conformance roles.

ADR-0015 reserves Get Modular composition semantics to the independent Get
Modular repository. The retained `foundation-module-semantics` class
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
