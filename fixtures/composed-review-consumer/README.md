# Editable Review project composition

<!-- cspell:words pnpmfile -->

This is a small project-owned integration of the existing EF artifact planner,
Get Modular, Effect and Live Module Updates. It supplies editable composition
and startup code for the maintained Review/Quota example. It is an exact private
source profile, not a published SDK, product adoption or a general plugin Host.
The [project integration plan](https://github.com/agent-teams-ai/extension-foundation/blob/main/docs/architecture/plugin-delivery-plan.md#project-integration-foundation-2026-12-13)
owns its scope; the [package guide](https://github.com/agent-teams-ai/extension-foundation/blob/main/packages/README.md)
owns the complete packet build and qualification commands.

## Two separate consumers

| Profile | Delivery and lifetime owner | Evidence boundary |
| --- | --- | --- |
| Existing composed Review TEST Host | Compiled qualification Host with its retained LMU 0.2 archive | Existing signed author, aggregate, orderly checkpoint/restart and native-resource campaigns |
| Editable project source | Ordinary public roots and the exact published LMU 0.4.0 archive, in its own install root | Actual selected-plan/configuration composition, invocation, replacement and custody cases in its own qualification |

The two profiles share the narrow Review-to-Effect custody bridge and native
resource owner. Their manifests, locks and LMU archives remain separate. The new
project does not acquire its implementation through the compiled TEST Host or
candidate-admission package. The old orderly restart proof does not establish
durability for the new in-memory project owner.

## Use the source packet

Use the packet's exact package manager and Node 26.12.1 or Node 24.22.3. Its
`project.json` records source, lock and archive identities. The LMU 0.4.0 archive
has SHA-256
`4c9b29448d1ebeb76c2c48b4a8008c06e8348b8afbe768e42121adb0c49aadb8`.
The ordinary profile also pins GM 0.8.0, its Effect adapter 0.1.2, Effect 4.1.4,
the pure owner contract and the selected EF archives. Install SQL peers only
when separately selecting the PostgreSQL profile below.

```sh
pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile
pnpm check
pnpm build
```

Editable code is in `src/`; `src/index.ts` exports the project contracts,
selection, authority, preparation and bootstrap. Build output is in `dist/`.
These commands compile the integration. The separate `qualification/` sources
contain its observations and assertions, not a hidden implementation of the
project's runtime. A consuming project supplies its actual signed catalog
selection inputs, configuration, resources and effect authority.

The pure `project-review-contract.ts` facade resolves to the independently
installed semantic contract. Authors implementing that contract need no EF,
GM, Effect or LMU runtime dependencies.

## Select first, compose explicitly

`captureProjectBasis(installation, configuration)` synchronously copies the
installation/domain identity, target/scope, desired/configuration revisions and
effective settings. `selectProjectReview(request)` then captures every eligible
signed candidate in the supplied inventory, reads its signed release manifest
and calls the actual existing planner. Failed capture cannot silently remove a
candidate from the universe. Its returned selection retains a detached, frozen
copy of the full actual planned result.

This finite graph supports one Review provider and optionally one artifact-only
base. The base has no executable contribution to GM. The Review/Quota carrier
and signed release declarations must agree. Selected Host, peer, optional,
provided-capability or permission declarations outside this literal graph are
refused; artifact dependency edges never create GM slots or effect grants.
Changing the graph requires an explicit project-owned declaration and binding.

The two required declaration records establish metadata compatibility. The
GM/LMU graph exposes the Review operation through `review` and `publishFinding`.
Quota metadata is validated and retained in the signed candidate; this graph
does not invoke a scheduler capability or enforce a quota on Review calls. The
separate author-conformance journey checks `admitQueue` and its three semantic
cases. Contribution requirements and GM slot requirements remain distinct.

The candidate closure binds the captured basis, exact canonical plan, artifact
roles and ABI/composition/facade identities. Generation identity remains
separate. A changed configuration, installation or plan cannot reuse the prior
selection identity merely because the executable digest stayed the same.

## Compose independent domains in one project

The single-provider selection above is retained for existing consumers.
`selectProjectReviewAndQuota(request)` adds the explicit two-domain reference:
one Review provider, one Quota provider and one shared inert base. The signed
inventory may include an alternative Review release. Both domain requests must
share the installation, scope and target, have distinct domain identities and
supply their own current-basis callback. Quota does not inherit Review settings.

The returned `plan` is the full installation plan. Both domain selections retain
that same plan, but their `selectedArtifacts` project only the exact closure for
that domain. The closure ID includes the local configuration basis and the
selected executable and base artifact identities. A Review-only replacement
therefore changes the Review closure without changing the Quota closure.
A change to the shared dependency is a change to both affected closures; this
reference does not provide a transaction spanning independent domains.

Wire the two selections with the ordinary owner-specific entrypoints:

| Responsibility | Review | Quota |
| --- | --- | --- |
| Reference authority | `createProjectReviewOwner` | `createProjectAuthority` |
| Preparation and compatibility | `createProjectReviewPorts` | `createProjectQuotaPorts` |
| Runtime bootstrap | `createProjectReviewHost` | `createProjectQuotaHost` |
| Invoke | `{ title, publish? }` | `{ queue, occupied }` |

Both use the shared local authority, custody and bootstrap mechanics; the
semantic contracts and LMU domain heads stay independent. A project may start
Quota after Review is serving. Update Review with its new selected descriptor
and current basis; do not replace the unaffected Quota runtime. Removing Quota
closes that runtime and drains admitted work without closing the other domain.
The Quota capability returns an admission result, not a reservation or global
scheduler transaction.

This is an explicit finite reference, not an automatic graph partition or a
general runtime manager. Both selected points use Add; EF contribution Replace
and LMU generation replacement are different operations.

## Wire the project-owned ports

After obtaining the actual initial selection, create the reference owner and
wire its ordinary LMU ports. The project supplies a synchronous resolver from
its selected installation state; the integration maintains no parallel catalog
or registry. For a finite example that state can be a `Map`:

```ts
const selected = new Map([[initial.candidate.description.generationId, initial]]);
const owner = createProjectReviewOwner(initial);
const ports = createProjectReviewPorts(
  description => selected.get(description.generationId), owner, environment,
);
const host = createProjectReviewHost({ initial, authority: owner.authority, ...ports });
const runtime = await host.start();
const result = await runtime.invoke({ title: "A document title" });
```

The resolver's result must match the complete requested descriptor, and its
basis must still be current. Each opened custody retains its original selected
closure before acquisition. Replacing a resolver entry cannot rewrite an
already prepared generation. Environment callbacks and owner receiver callbacks
are receiver-free; closures and explicitly bound methods remain usable.

`environment` supplies the native resource directory, a project-owned borrowed
file handle, resource records/observations and invocation/readiness hooks. The
generation owns its acquired file through Effect. Physical filenames bind
installation, domain and generation, so independent installations may share a
parent directory and the same local labels. Neither this owner nor LMU closes
the borrowed handle or deletes the project's data directory.

A new release can be planned after the Host is already running. Update the
project's desired basis, run `selectProjectReview` with
`currentBasis: () => owner.desiredBasis().basisId`, and place its actual result
in the project's selected state. Then pass its descriptor to the existing
`runtime.startUpdate({ attemptId, candidate })`. The initial resolver callback
continues to see that project state; no Host reconstruction is required.

The returned start result, original handle, publication observation, completion,
reconciliation and cleanup remain LMU's own types and operations. Keep the
selected artifacts/configuration and original handles for as long as their
actual owners or reconstruction obligations require them.

## Current authority and real cleanup

`createProjectReviewOwner` is an editable single-process reference authority.
It holds the desired basis, a monotonic authority epoch, canonical head and
original receipts together. Its existing `UpdateAuthority.publish` compares
captured basis and expected head, then commits head and original receipt without
suspension or candidate code. Changing the desired basis during preparation
therefore refuses the old publication even when the LMU head has not changed.
The epoch also prevents an old request from regaining authority after an
A-to-B-to-A basis change.

The receiver checks current generation/closure, enabled state and the current
grant, then records the finding in one operation. Selection, signatures and
settings are not grants. `setGrant` is the finite reference owner's control;
an application supplies its own current authorization and business-effect
operation. An awaited permission check followed by an independent write is
not the receiver contract. The reference findings remain project-owned state
after a generation closes.

`createProjectReviewHost` returns an inert controller synchronously. `start()`
captures initial custody before calling or awaiting preparation. Successful
construction transfers that owner to LMU. If startup fails, `initialCleanup()`
retains the original cleanup promise; `close()` observes that same owner and
outcome. After successful transfer, `close()` returns LMU's actual close
snapshot. Neither path removes the project workspace.

Before removing executable routing, invalidate the owner's enabled state and
close the actual runtime. Already admitted work retains its generation and
resources until settlement; its later effect still needs current receiver
authority. Treat `complete: false`, pending work and cleanup debts as retained
ownership. The native Effect Scope used here has no recovery API for a failed
finalizer, so repeating its original close cannot fabricate successful retry.
Manual qualification teardown of a retained file is not application recovery.

The reference owner's receipt capacity is a lifetime bound for this process;
it provides no persistent restart, purge or automatic turnover. Products own
their business state and supported operation policy.

## Diagnose refused or incomplete operations

| Observation | Meaning and next step |
| --- | --- |
| `invalid-project-multi-domain` | Check that the two domain identities differ and their installation, scope and target agree. |
| `project-plan-refused:...` | Resolve the planner's typed refusal against the complete signed inventory; never silently drop a failed candidate. |
| `unselected-project-candidate` | Resolve the exact selected descriptor before preparing the generation. A matching ID alone is insufficient. |
| `stale-project-selection-basis` or `stale-project-basis` | Capture the current desired configuration and start a new explicit attempt. Do not reuse the rejected original receipt as a commit. |
| `boundary-closed` | No new invocation was admitted; observe already admitted work through its original owner. |
| Incomplete cleanup | Retain the original cleanup report and physical resource ownership until the actual owner settles it. |

A signature confirms captured bytes, not authorization to invoke a business
effect. Inspect publication and cleanup separately, and keep raw subprocess
output, credentials and application data out of reports.

## Optional PostgreSQL composition

LMU 0.4.0 exports `openPostgresAuthorityStore` from
`live-module-updates/postgres`. It is an optional existing owner, not an EF
database dependency. Follow its
[selected PostgreSQL Host guide](https://github.com/agent-teams-ai/live-module-updates/blob/1bdad4636500efd4adad0270d6f1aa18494dfab2/docs/architecture/cooperative-operation-usage.md#selected-single-host-postgresql-authority)
for connection/domain options, explicit schema installation, process-lock
ownership and supported database/runtime versions.

The same preparation and compatibility ports can be passed to
`session.attach({ ...ports, limits })` after opening that Host session. The
PostgreSQL session owns bootstrap custody, the durable head and original
receipts. Use its attached LMU runtime and its session close/reconciliation
operations. Do not introduce a second in-memory head by also calling this
reference bootstrap or by treating `createProjectReviewOwner` as the durable
authority. The ports require only the project's `isCurrent` and atomic
`receive` callbacks; they do not require access to PostgreSQL's private authority.

Before creating these ports for each new PostgreSQL Host session, create a fresh,
empty scratch directory and supply it as `environment.directory`, for example
using a new `mkdtemp` child of a project-owned scratch parent. Keep the stored
installation, domain and generation identities unchanged. Reconstruction keeps
the same generation, whose deterministic marker path is exclusively created.
Its Effect finalizer closes the descriptor but leaves that file. Reusing a
previous session's directory unchanged can therefore fail with `EEXIST`, even
after orderly shutdown. Keep scratch separate from borrowed project data and
the PostgreSQL session's lock directory. Remove old owned scratch only after
its original owners confirm complete cleanup. A fresh directory does not settle
retained cleanup debt or establish durable recovery.

Persist and resolve the exact stored candidate and its owner configuration
before attachment. Keep the original creation descriptor in the domain options;
the session reconstructs its stored current head. A canonical durable domain
identifies one installation within its store. Coordinate external configuration
changes with the existing session control/basis protocol and retain unknown
outcomes; a local configuration check alone does not make the durable commit
atomic with external state. That project integration needs its own qualification.

The optional installed qualification uses a separate project copy and
`EF_PROJECT_POSTGRES_BIN` pointing to the selected PostgreSQL 19.0 native
tools. The ordinary project packet does not acquire SQL peers. The dedicated
fixture has a private socket-only cluster, separate stable domain locks,
and fresh scratch for each actual process. The fixture keeps one immutable
inventory of the signed candidates and their configuration; the database alone
selects the committed descriptor. Its initial, rejected, reconstructed and
disabled observations are separate from a product-owned configuration store.
Use the actual hosted results before claiming that profile is qualified.

The selected LMU PostgreSQL profile is one Linux machine/process with
process-bound resources and finite lifetime receipt count/byte limits. It does
not provide automatic history turnover, stale-backup restoration, multi-machine
failover or custody for external resources that survive process death. This
packet's ordinary in-memory campaign remains distinct from the optional
PostgreSQL qualification and does not establish crash recovery.
