---
id: OD-002
type: open-decision
status: open
owner: architecture
summary: Choose concrete key custody, signing quorum, freshness, retention, and offline operating parameters.
related:
  - ADR-0002
  - ADR-0003
  - ADR-0004
  - ADR-0005
  - ADR-0017
  - ADR-0018
---

# OD-002: Catalog Security and Offline Operational Parameters

## Bounded candidate and custody continuation, 2026-12-12

[ADR-0018](../decisions/0018-signed-bounded-catalog-candidates.md) selects the
private signed schema-2 finite candidate window, exact capture binding and
retained old-reader migration under the current owner assignment. The
[reviewed R5 handoff](../architecture/plugin-delivery-plan.md#reviewed-r5-persistence-and-backup-handoff)
uses an exclusive TEST Host writer, actual process interruption and backup
recovery with independent high-water state. TUF cache advancement remains
retained even when catalog admission fails. These selected library/test
mechanics do not decide production custody, clock, quorum, RPO/RTO or service
deployment; the decision remains open for those policies.

## Accepted bounded reader profile, 2026-12-11

The owner selected the two-package option A in PR #87.
[ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md)
authorizes the portable catalog and Node TUF reader with ordinary strict expiry
in connected and offline operation. The exact package boundary and this bounded
trust profile are decided. Production custody, quorum, clock/recovery, retention
and service deployment parameters remain open as described below; no global TTL
or offline grace policy is inferred. The
[current delivery plan](../architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence)
tracks package implementation and genuine installed-archive qualification.
The TEST evidence and prior proposal below remain historical source records.

## Decision required

Choose production parameters and recovery procedures for signed catalog
snapshots without weakening self-hosted or future air-gapped operation.

## Constraints

- Snapshot metadata must prevent rollback and freeze attacks and must identify
  its catalog authority, version, schema, content digest, and validity window.
- Artifact signing through Cosign does not replace catalog snapshot signing or
  catalog governance evidence.
- Managed, self-hosted, and future air-gapped deployments need different key
  custody adapters but the same verification semantics.
- No guessed global TTL, including a hard-coded 24-hour value, becomes policy.
- A stale, unknown, or revoked authority state fails according to an explicit
  operating profile and never silently falls back to another catalog.
- Catalog snapshot and offline operating profiles remain subject to their own
  semantic conformance and qualification. This catalog question does not decide
  a consuming product's release scope or canonical database.

**Scope clarification, 2026-11-05:** Orchestrator's accepted
[ADR-0114](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/main/docs/decisions/0114-canonical-backend-stack-and-distributed-role-adoption.md)
selects native PostgreSQL for local and hosted authority, and
[ADR-0115](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/main/docs/decisions/0115-canonical-fully-local-v1-adoption.md)
requires Fully Local V1. EF's accepted
[ADR-0003](../decisions/0003-postgresql-canonical-catalog-state-and-signed-snapshots.md)
retains its original catalog rollout context and possible later SQLite FTS5
search projection; that is not a SQLite product-authority fallback or evidence
that offline catalog capabilities are already implemented. Its accepted body is
unchanged. The security and offline parameters in this record remain open.

## Options

### Proposed baseline

Use TUF-compatible metadata semantics for root rotation, delegated online
signing, freshness, and rollback protection. Use platform KMS or HSM adapters for
managed deployments and explicitly configured local custody for self-hosted
deployments. Keep the protocol independent of any one cloud KMS.

This is a proposal, not an accepted dependency or key topology.

### Alternatives requiring comparison

- A single online signing key with external backup. Simpler, but weaker against
  key compromise and operator error.
- Cosign-only signatures over snapshot blobs. Reuses artifact tooling, but does
  not by itself define root rotation, delegation, expiry, or rollback semantics.

## Executable strict-expiry candidate, 2026-12-11

**Historical TEST checkpoint before ADR-0017 package admission.**
PR #87 subsequently delivered the accepted private readers. The source and
results below retain their original candidate scope rather than qualifying
later package bytes.
The inspected source is under
[`tests/qualification/catalog` at `7b00f34b`](https://github.com/agent-teams-ai/extension-foundation/tree/7b00f34bc945dd1d712ef05ce0d269f96e4d6478/tests/qualification/catalog).
It uses the public `Updater` and `Fetcher` contracts of
[`tuf-js@6.0.3`](https://github.com/theupdateframework/tuf-js/tree/043f5e08fb601713c47f74071d97b32741f448cd)
and standard [TUF metadata semantics](https://theupdateframework.github.io/specification/latest/index.html).
The exact dependency is locked in this repository. The upstream implementation
is MIT-licensed and accepts the repository's Node 24 and 26 versions.
`@tufjs/models@5.0.3` and `@tufjs/canonical-json@2.0.0` construct signed TEST
metadata; the proposed reader does not own a publisher or invent cryptography.
An upstream conformance result does not qualify these EF adapter bytes.

| Candidate profile | Actual mechanism and bounded claim |
| --- | --- |
| Connected reader | Standard TUF repository served by a disposable loopback HTTP server; pinned bootstrap root, root rotation, metadata expiry, target length/hash and retained-version checks |
| Strict offline import | Read-only directory containing the same signed repository format; a public `Fetcher` feeds the standard `Updater`, preserving sequential roots, metadata cache and accepted checkpoint without network or cached-only bypass |

The executable cases cover exact/longest-namespace/default authority selection,
conflict refusal and no fallback; old-and-new root thresholds; rejected retired
targets keys; expired and tampered metadata; rollback across a new process;
interrupted publication followed by recovery; and offline missing-root,
expiry and tamper refusal. The closed schema 1 payload separately binds
authority, version, validity window and content digest. A same-version change
refuses as equivocation. Public moderation outcomes remain distinct, and
restricted outcomes refuse new resolution without acquiring product authority.

The [catalog-to-artifact join](../../tests/qualification/artifact/catalog-artifact.ts)
puts the actual published OCI repository, digest and publisher reference into
the signed catalog. The independently installed artifact consumer then verifies
and uses that exact selected artifact through its existing authority boundary.
Changed target bytes, an expired timestamp and a signed wrong-authority payload
must refuse before any artifact delegation. This is an executable TEST join,
not an admitted catalog package or product integration. The
[exact-source package campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900277/job/150173116753)
passed the joined path on Node 26 and Node 24, and the
[shared Node 24 campaign](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173117189)
passed every catalog case. Those executions qualify this TEST adapter; the
additional supported package and protected delivery gates remain separate.

### State, clock and recovery limits

The consuming Host supplies the approved bootstrap root and selected authority,
protects and serializes the metadata directory, and durably retains the accepted
catalog checkpoint. Explicit first-use bootstrap refuses a nonempty cache;
failed trust state is not silently reset. Root/key rotation retains logical
authority identity. Production key generation, custody, signing, moderation,
publication and backup remain with the catalog owner under
[ADR-0003](../decisions/0003-postgresql-canonical-catalog-state-and-signed-snapshots.md).

The payload clock handle is captured at invocation. TUF itself uses the host
wall clock fixed for each new `Updater`; its public API provides no injected
clock. Payload clock injection therefore does not establish TUF clock control.
The upstream file cache and this fixture demonstrate orderly restart, not
atomic recovery after power loss or concurrent writers. No key quorum, expiry,
skew allowance, retention, grace period, RPO or RTO is inferred from fixture
values. Offline import enforces ordinary expiry and does not promise indefinite
air-gapped availability or N/N-1 payload migration.

### Remaining decision and execution route

The strict connected-plus-offline reader and portable routing contracts were
selected in ADR-0017 and delivered by PR #87. The earlier
[private catalog admission packet](OD-003-module-runtime-and-public-spi-choices.md#private-catalog-admission-proposal-2026-12-11)
retains the package alternatives and incremental estimates before that delivery.
Routine routing, parsing and verifier corrections plus independent qualification
within the selected profile do not require a new operational-policy choice.

The remaining decisions concern caller-owned custody and deployment parameters;
the private package boundary and strict trust profile are already accepted.
A real deployment still needs its owner's documented custody,
clock/recovery and availability policy. Managed KMS/HSM integration, grace-based
offline operation, publication service and moderation retention are separate
owner work, not missing implementation in this reader. This packet does not
resolve OD-002 or change an accepted ADR.

## Acceptance criteria

- Specify root and delegated key roles, threshold, custody, rotation, revocation,
  emergency recovery, and audit evidence for each deployment profile.
- Specify snapshot versioning, expiry, clock-skew tolerance, retention, and
  rollback or freeze detection.
- Specify connected, intermittently connected, and air-gapped operating profiles
  with explicit stale-data behavior.
- Specify moderation evidence retention, public tombstone retention, backup,
  restore, RPO, and RTO requirements.
- Prove root rotation, compromised-key revocation, stale snapshot rejection,
  rollback rejection, interrupted publication, restore, and N/N-1 compatibility
  with executable fixtures.
- Qualify the chosen libraries and versions before they become dependencies.

## Resolution

Open. When resolved, set `status: resolved`, add `resolved_by: ADR-NNNN`, and
retain the deciding ADR in `related`.
