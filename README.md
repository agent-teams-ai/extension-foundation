# Extension Foundation

Product-neutral extension artifact, trust, distribution, isolation, and
conformance primitives shared by Agent Teams products.

This repository will provide common technical infrastructure for Orchestrator,
Agent Runtime, Frontend, and future products. Every product retains its own
domain language, feature-owned extension points, authority, state, and host.

Start with the [Plugin Delivery Plan](docs/architecture/plugin-delivery-plan.md)
for plugin-specific contracts, delivered private profiles and remaining qualification.
The [current plugin work and evidence](docs/architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence)
uses independently installed test consumers; real product integration and module
implementation are separate work streams. The
[current system map](docs/architecture/live-extension-system-map.md) connects
modules, plugins and live replacement to their decisions and evidence.
The separate [Live Module Updates foundation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/foundation-delivery-plan.md)
coordinates the shared application foundation and the owning update operation;
its maintained [status guide](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/status.md)
separates qualified profiles from additional proposed guarantees.

## Product vision: live application evolution

**High priority: users and agents should be able to change substantive frontend
and backend logic while the application remains running.** Changes should become
reusable plugins that survive restart, can be shared, and can be enabled,
disabled or removed. Eligible built-in features should be manageable through
explicit module boundaries, with trusted product invariants preserved.

Read the [owner's expanded vision](docs/open-decisions/OD-003-module-runtime-and-public-spi-choices.md#owner-prioritized-live-application-platform-vision-2026-11-18)
before designing feature or module boundaries. It is a foundation for future
design, with supported live-update profiles and reliability established through
[source research and bounded spikes](docs/research/live-application-evolution-vision-and-executed-spikes-2026-11-18.md).
The current implementation/adoption status remains explicit below.

## Status

Five `0.x` libraries are owned by
[ADR-0016](docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md)
and its scoped package-set successor
[ADR-0017](docs/decisions/0017-private-catalog-and-artifact-planner-packages.md).
[ADR-0020](docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md)
selects public npm releases as `0.x` ordinary libraries. Core, node-artifact and
artifact-planner are at `0.2.0`; catalog and node-catalog are at `0.1.0`. Install,
update, migration, the verified compatible set and the release runbook live in
[Package releases](docs/architecture/package-releases.md):

| Package | Responsibility | Public usage and executable examples |
| --- | --- | --- |
| `@extension-foundation/core` | Owner-defined contribution contracts, exact revisions, explicit omissions and bounded inert metadata | [Core guide](packages/core/README.md), [installed consumers](tests/packaged-core.test.ts) |
| `@extension-foundation/node-artifact` | Digest-pinned OCI retrieval, direct-key Cosign verification, captured ESM evaluation, distinct captured Wasm bytes and typed Host bindings | [Node artifact guide](packages/node-artifact/README.md), [real native campaign](tests/qualification/artifact/packed.qualification.ts) |
| `@extension-foundation/catalog` | Portable authority routing, closed candidate windows, rollback checks and exact release/capture matching | [Catalog guide](packages/catalog/README.md), [installed catalog consumers](tests/qualification/catalog/packed.qualification.ts) |
| `@extension-foundation/node-catalog` | Official TUF verification with strict connected and offline expiry | [Node catalog guide](packages/node-catalog/README.md), [signed trust campaign](tests/qualification/catalog-trust.test.ts) |
| `@extension-foundation/artifact-planner` | Bounded artifact dependency planning through an explicit caller-owned WASM instance | [Planner guide](packages/artifact-planner/README.md), [installed Node and Chromium consumers](fixtures/pubgrub-wasm-spike/ts/qualify.ts) |

[ADR-0018](docs/decisions/0018-signed-bounded-catalog-candidates.md) extends the
catalog profile with one signed finite candidate universe and actual retained
old-reader migration. [ADR-0019](docs/decisions/0019-verified-wasm-artifacts-and-finite-native-qualification.md)
adds a distinct Wasm capture capability qualified through the existing finite
Linux Extism/Wasmtime TEST executor; capture itself grants no execution authority.

These are provisional `0.x` libraries: a minor release may break the API and
ships a migration guide. The former
[package admission records](https://github.com/agent-teams-ai/extension-foundation/tree/566057324114690c8a66cc35eab2f258598445a6/architecture/package-admissions) recorded each
candidate's admission; [ADR-0027](docs/decisions/0027-release-platform-packages-from-checked-archives.md)
replaced them with the package catalogs. The
[2026-12-04 qualification successor](docs/research/packaged-foundation-qualification-2026-11-26.md#2026-12-04-successor-package-qualification--exact-refreshed-source)
retains the original pair's frozen-install, independent-consumer and signed-OCI
evidence; it cannot qualify the three additional identities. Their installed
campaigns cover strict catalog trust, the planner's actual WASM and a joined
catalog-to-planner-to-artifact operation in disposable consumers. Ordinary-library
admission does not admit a public plugin SPI or production Host, or prove product
authorization or hostile-code containment. Public npm publication of exactly the
admitted archives follows ADR-0020; it changes none of these limits.

The R1–R6 functional qualification and protected delivery completed through
[PR #91](https://github.com/agent-teams-ai/extension-foundation/pull/91) on main
[`9aeaf93c`](https://github.com/agent-teams-ai/extension-foundation/commit/9aeaf93c0fbf3be46a401a2b07de9b2f0dd752ac).
The [current readiness and follow-up](docs/architecture/plugin-delivery-plan.md#current-readiness-and-bounded-follow-up-2026-12-12)
records the completed main checks, the two historical R6 failures whose causes
remain unproven, and the current native-command diagnostics/settlement correction.
Passing reruns do not diagnose those earlier failures.

Production Host admission, durable product installation/grants, stable public
SPI, catalog operations and stronger containment profiles retain their owner
gates. Scale and human authoring measurements remain qualification work for their
stated profiles. The current readiness record and
[accepted-plan coverage](docs/architecture/plugin-delivery-plan.md#accepted-plan-coverage)
separate these remaining plans from delivered private package behavior.

For a new static application, start with the existing
[Get Modular consumer quickstart](https://github.com/agent-teams-ai/get-modular/blob/main/docs/guides/consumer-quickstart.md)
and the consumer's accepted artifact pins and admission. A reusable headless
feature does not need a public plugin SPI or complete live replacement first.
The [headless plugin and UI design](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/architecture/headless-plugins-and-ui.md)
is a proposal for portable behavior and optional presentation, not a published
SDK, renderer or universal UI language.

## Accepted Direction

- OCI Distribution is the artifact transport and storage standard.
- ORAS performs OCI artifact operations.
- Cosign provides signature and provenance workflows.
- GHCR is the first hosted registry target.
- Harbor is the first self-hosted registry conformance target.
- Installation, activation, rollback, and audit pin immutable digests.
- Artifact registries, extension catalogs, and product authorization remain
  separate.
- PostgreSQL is the only canonical state for each writable catalog source.
- Signed catalog snapshots and search indexes are derived, reproducible outputs.
- Federation routes each extension to one explicit authority and fails closed.

Neutral module, capability, implementation, and slot identities; module
declarations; dependency bindings; deterministic graph compilation; immutable
plans and digests; and bounded composition diagnostics belong to
[`get-modular`](https://github.com/agent-teams-ai/get-modular). Extension
Foundation does not duplicate that composition core. Only the package `host`
imports it, as ADR-0024 decides; every other package here does not. Product-owned
adapters may consume both repositories while the product host retains loading,
authorization, lifecycle, readiness, routing, and recovery authority.

The [adoption record](packages/README.md#adoption-record) states what is verified
for the plugin contract and the Host ports.

See the [documentation index](docs/README.md) and
[architecture decisions](docs/decisions/README.md).
For industry patterns, production hot replacement and the pinned OpenClaw
audit, start with the [plugin research reference](docs/research/plugin-system-research-reference.md).
Research supplies evidence and qualification scenarios; it does not admit a
runtime or replace an approved decision.

## Development

<!-- cspell:words rustup -->

Use Node **26.12.1** from `.node-version` and the exact **pnpm 11.20.0** from
`packageManager`. Node 24 is a separately qualified consumer runtime; the
repository's development commands use the pinned Node 26 route. The planner's
build also requires Rust **1.92.0** and its `wasm32-unknown-unknown` target.

```bash
node --version
pnpm --version
rustup toolchain install 1.92.0 --profile minimal --target wasm32-unknown-unknown
pnpm install --frozen-lockfile
pnpm tooling:qualified:check
pnpm --recursive --filter "./packages/**" build
pnpm docs:info
pnpm docs:find -- "extension lifecycle"
pnpm typecheck
pnpm qualification:check
```

Follow the [authoring and qualification route](packages/README.md#authoring-and-qualification-route)
to select a disposable example, install private archives and run the applicable
native or browser campaign. It names each required tool. Use `pnpm docs:doctor` when Docs
Protocol reports recovery is needed, rather than as an unconditional build step.

Engineering policy and deterministic checks come from the exact published
`@agent-teams/engineering-foundation` development dependency.

Finite external commands use [node-or-bun](https://github.com/agent-teams-ai/node-or-bun)
with an explicitly selected adapter under the
[shared process contract](https://github.com/agent-teams-ai/.github/blob/main/docs/development-tools.md#node-or-bun-process-execution).
Keep native custody exceptions explicit at their existing owner; do not add a
parallel command or lifecycle framework.

Document discovery and create-only authoring use the canonical unified Docs
Protocol profile at `architecture/foundation/docs-protocol.yaml`. Start with
`pnpm docs:info`, then preview a new document with
`pnpm docs:new -- --type <type> --id <id> --title <title> --owner <owner>
--summary <summary> --dry-run --json`. After review, replace `--dry-run` with
`--apply --expect <reviewed-result.planDigest>` and keep all intent inputs identical.
The writer never edits indexes; add the exact reported link to the reported
index. See the [authoring Skill](.agents/skills/docs-authoring/SKILL.md).

### Docs checks and managed history

The current `.github/workflows/docs-protocol.yml` uses the qualified ordinary
`docs-protocol-authoring.yml` source. It keeps the required
`docs-protocol / docs-protocol-check` result and runs the existing native
`pnpm docs:protocol:check`: the released Docs check, Markdown/spelling checks and
all authoring contract tests. Exact development dependencies, the native lock,
the portable profile and the four qualification scenarios remain locally owned.
Compatible package updates use their producer qualification and normal native
checks; they do not need a new managed Cohort rollout.

The exact stable31 integration and managed-state records from
[the prior main](https://github.com/agent-teams-ai/extension-foundation/tree/65233d072c7010938b1d641ff70b1341769d76fb)
are retained under `tests/fixtures/docs-managed-stable31/`. Their original paths,
digests and workflow pin describe that historical installation. They are not
current managed qualification, recovery authority or a recipe to restore the
old caller. The qualification test preserves their bytes and scenarios while
checking the current ordinary caller. Any future managed installation or recovery
still needs its own explicit authority; the archive grants none.
