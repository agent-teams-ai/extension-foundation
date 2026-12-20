---
id: ADR-0023
type: adr
status: accepted
owner: architecture
approved_by: implementing-agent-under-owner-assignment
accepted_at: 2026-12-20
summary: Selects an exact Title-only LMU 0.5 TEST cohort with fresh recent-history domains and compatible recovery while retaining prior cohorts.
related:
  - ADR-0021
  - ADR-0022
---

# ADR-0023: Title TEST cohort with durable recent history

<!-- cspell:words mikro -->

## Context

The owner requires all 38 TEST acceptance criteria, including R3's actual
receipt pruning followed by stale-replay refusal. The existing editable project
cohort pins LMU 0.4.0, whose lifetime history does not prune. A synthetic unknown
observation on that cohort cannot establish R3.

The owner assigned this narrow Title-only cohort. It changes no EF public API,
package ownership, accepted ADR bytes or production admission. ADR-0021 and
ADR-0022 remain effective. Independent technical review confirmed the release/main runtime comparison,
public API alignment and schema-2 recovery boundaries before acceptance.
Source presence is not completed qualification.

## Decision

### Exact Title cohort

Select `title-rule-integration-v1` through the existing explicit Title-profile
input. Qualification-owned `title-kit-profile.ts` supplies the exact cohort
constants. Reuse the kit, packet and installed-consumer checks with a closed
explicit cohort choice. No ambient version detection or general dependency
resolver is introduced. Preserve the default `project-review-integration-v1`
LMU 0.4.0 cohort and legacy authoring LMU 0.2.0 cohort, their exact archives and
historical proof.

The Title cohort selects official `live-module-updates@0.5.0` registry bytes:

| Subject | Exact identity |
| --- | --- |
| Archive SHA-256 | `d871f414d3ea140a7066a918b9e7f0cae469362ffde96a7a672ad624dda024ad` |
| Registry SRI | `sha512-E5DqDoSQ3Qddn990kpY8bva/skhj2mS10pT2MfEFTMrilXxXa70iSFGyHjkPhu2eksvoxmeKWOonQzC/ls/Gsw==` |
| Release source | `52f3f7f323575d3974137f156b23b34e5d63bfde` |
| Reviewed later main | `5cab66e0859c92dc69ca7bb67685ae5e1f1ef555` |
| Node engines | Node 24.22.3 or Node 26.12.1 |
| SQL peers | `@mikro-orm/core@7.2.14`, `@mikro-orm/postgresql@7.2.14` |

The public registry attestation identifies the release source, main workflow
`.github/workflows/npm-release.yml` and
[release run 49307751613, attempt 1](https://github.com/agent-teams-ai/live-module-updates/actions/runs/49307751613/attempts/1).
Its subject digest matches the downloaded archive's official SRI. Parsing that
statement and matching bytes is not independent attestation signature
verification. Retain the original registry metadata, archive and attestation
with the qualification packet.

Release-to-later-main comparison has no runtime source or cooperative-usage
contract changes. The package delta is CI scripts and a development Foundation
upgrade, 4.0.3 to 4.4.0. Do not attribute registry bytes to later main or upgrade
EF tooling as a side effect. A separate Title SQL peer lock preserves the 0.4.0
peer lock; record exact resource peer resolution and all installed integrity
facts with the Title cohort.

### Fresh recent-history domain

Create a fresh schema-2 Title TEST domain with explicit
`history.retention: 'recent'`, attempt and byte bounds. LMU 0.5.0 separates
`store.create` for first installation from `store.openExisting` for reopening.
Do not infer creation from failed reopening, delete/recreate a record, reset
history or relabel schema 1 to obtain recent-history behavior.

After attachment call `session.createIntent` with the approved closure,
contract and profile, then pass that exact intent to `runtime.startUpdate`.
The revision-bound intent owns attempt and physical generation identity. Retain
the original intent and handle; never generate a fresh intent for a retry.
Preparation resolves the approved closure rather than assuming generation IDs
are artifact versions. EF selects artifacts, GM constructs the graph and LMU
owns publication, history and retention. No local pruning algorithm, second
active head or recovery coordinator is added.

Before first creation, retain a verified compatible installed 0.5.0 Host,
dependency lock, original creation descriptor, domain/incarnation, configuration
and exact committed candidate artifacts. Qualify interrupted initialization and
reopening using those inputs. If those recovery prerequisites are missing,
keep the lifetime profile and report R3 pending.

### Required evidence and compatible rollback

The bounded R3 TEST uses recent history with `maxAttempts: 3` and
`maxBytes: 32768`, and runtime bounds of two attempts, one candidate, one
retained predecessor and four active work items. These are scenario limits,
not a new public default or capacity promise. LMU recent history compacts
settled runtime handles before subsequent requests; this does not require
resetting the session or durable history. Drive actual count and byte
pressure; use enough completed operations to prune the first retained original.
Observe that original while known, then the same original as unknown, while
the current committed head remains independently known. Replay the exact old
intent: require stale-intent refusal and zero additional preparation,
publication or business effects. No invented receipt or fresh intent may
substitute for this observation. KIT reports unknown historical outcome and
freshness without inferring an old success.

A cold process reopens the same schema-2 domain/incarnation and original
creation descriptor through `openExisting` with compatible 0.5.0 code and
configuration. Preserve current head, disabled state, retained history and
outstanding resource obligations. Reconcile unknown publication through the
original LMU owner before another operation; pruning never authorizes replay.

Rollback of executable behavior is a new authorized operation and generation
using retained verified candidate bytes and current grants. It remains on the
compatible schema-2-capable 0.5.0 Host. LMU 0.4.0 cannot service that record;
downgrading to it is not recovery. Keep the legacy cohorts separate rather
than migrating their persisted domains.

### Ownership and delivery

Qualification owns cohort constants, archive/peer-lock selection and installed
source/type checks. The TEST Host owns fresh-domain policy, consent, original
creation facts and physical recovery. LMU owns its state schema, intent,
compaction and durable authority. No public SPI or production Host is admitted.

Estimate 60–120 integration LOC, 150–250 test LOC and 50–90 documentation LOC.
The tradeoff is a second explicit TEST cohort and schema-specific recovery
packet; it avoids replacing settled dependency evidence or copying LMU history
locally. The decisive falsifier is a pruned intent causing another preparation
or effect, or a cold reopening that changes the committed history/head basis.

Retain exact executed results in the
[verification record](../research/title-rule-test-verification-2026-12-20.md)
and current delivery plan. Accepting this decision does not claim that the
native R3 campaign, independent author or joined browser journey passed, or that
this candidate was published or adopted in production.

## Consequences

- Title can prove real R3 compaction while earlier cohorts retain their
  original guarantees and evidence.
- Schema-2 creation commits to compatible schema-2 recovery, including after
  interrupted initialization; an older reader cannot restore service.
- Changed Title archive/peer-lock inputs select their affected installed and
  native checks; unchanged historical cohort evidence remains historical.

## Rejected alternatives

- Simulate unknown receipts on 0.4.0: it does not test pruning.
- Upgrade all project/authoring cohorts: the concrete need belongs to Title.
- Prune in EF or the Host: LMU already owns the mechanism.
- Reopen schema 1 as recent, or downgrade schema 2 to 0.4.0: either discards the
  durable installation and recovery contract.
