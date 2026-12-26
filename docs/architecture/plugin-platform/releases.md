---
id: architecture.plugin-platform-releases
type: architecture
status: proposed
owner: architecture/tooling
summary: One version line for the platform packages, separate packing without tests, a clean rebuild that must match, and publication of the recorded archives.
related:
  - ADR-0020
  - ADR-0027
---

# Plugin Platform Releases

## Purpose

A release of the platform must be a routine action. Today every change to tests or
tools makes the stored evidence stale, and a person copies digests into several
files in a second commit.

## Decision

[ADR-0027](../../decisions/0027-release-platform-packages-from-checked-archives.md)
specifies one version for all packages of this repository and this path on `main`:

| Job | Workflow | Does | Rights |
| --- | --- | --- | --- |
| `pack` | `Package conformance` | Clean checkout, build, archives and `release.json` with their digests. Runs no tests | read |
| `package-conformance` | `Package conformance` | Installs **those** archives in clean projects, runs the fixtures | read |
| `prepare` | `npm-release.yml` | Requires green `CI` and `Package conformance` of this commit; builds again on a clean machine without tests; compares every archive byte by byte with the tested one | read |
| `record` | `npm-release.yml` | Stores the archives and `release.json` in a GitHub Release marked as a pre-release. Runs no code from the repository | `contents: write` |
| `publish`, `promote` | `npm-release.yml` | The organization's reviewed publisher in the `npm` environment | `id-token: write` |
| `verify` | `npm-release.yml` | Between those two: registry bytes and a clean installation from npm | read |
| `finish` | `npm-release.yml` | Removes the pre-release mark | `contents: write` |

Why packing is separate: test code and its tools must not be able to change what is
published. The rebuild proves that the tested archive comes only from the commit. It does
not protect from a harmful build dependency, because both builds use the same lockfile;
installation runs without scripts.

The workflow name `npm-release.yml` and the environment `npm` do not change: npm trusts
exactly this pair for every existing package.

Changesets, the release pull request, API baselines, the candidate tag and the migration
guide for each breaking change stay.

## What disappears and what stays

| Disappears | Stays |
| --- | --- |
| Jobs `collect-evidence` and `package-admission` | Required checks `check`, `commit-author-identity`, `docs-protocol`. The two removed jobs are not in the required list today, so protection of `main` needs no change |
| `architecture/package-evidence-policy.json`, `architecture/package-admissions/` | `package-catalog.json`, one accepted owner decision for each package |
| `architecture/checks/admission-evidence/` and its tests, the record part of the topology check | The rest of the topology check: identity, layers, licenses, exact dependencies |
| Copying digests in a second commit | Digests in `release.json`, npm provenance |

The archive names and the package list now used from that folder move to the release
tooling. References in `source-dependencies.yaml`, the qualification selection and
[package releases](../package-releases.md) change in the same pull request. Every named
qualification of today, such as the Node 24, browser and native ones, keeps running.

## Released packages

The release tooling has one explicit list. Until step 11 it contains the five existing
packages. `host` and `kit` are `private`, are built and tested as archives, and are not
in the list, so no accidental first publication happens. Step 11 adds them; their first
upload is interactive, as npm requires, from the recorded archive.

`core` may be released between steps 2 and 11 as an ordinary `0.x` breaking release with
its migration guide.

### First Host and Kit release

1. E5 may prepare documentation, baselines and local candidate archives
   in parallel. Keep both packages private and outside the publish list
   until [E1–E4](fixtures-and-end-to-end.md#step-11-dependencies) and the
   required integrations qualify. Follow [ADR-0030](../../decisions/0030-author-kit-package.md).
2. Reconcile legacy exports and their qualification consumers. Include
   the changelog, migration path for the next 0.x minor, React peer ranges
   in the archive and the matching browser export inventory. Prove the
   packed set installs without workspace paths or catalog placeholders.
3. E6 uses those exact packed candidates. Resolve material issues before
   E7. Identify the candidate by source revision and archive digests.
   Report platform gaps and blocked or skipped scenarios separately.
4. Do not merge a version proposal without the owner's explicit release
   decision. Require both the candidate's applicable CI and conformance
   evidence and the first-upload confirmation by the owner for Host and
   Kit. A decision to continue development does not authorize publication.
5. Publish recorded bytes through the existing route, verify registry
   bytes and clean consumption, then promote only when eligible.
   Reconcile uncertain uploads before retrying. A later consumer adoption
   decision remains separate from this package release.

### From local integration to a release commit

Postponing CI review shortens the development loop. It leaves the
release decision in this order.

| Target | Work that can proceed | Evidence still required |
| --- | --- | --- |
| Integrated development revision | Prepare guides, API comparisons and private packed examples. Exercise all available applications locally. | Final platform coverage and reference measurements for E1–E4. Keep the packages private. |
| Qualified fixtures and integrations | Complete E5 packaging. Use the actual archives in clean projects and hand the same bytes to the independent authors in E6. | Resolve findings and repeat affected cases for any new bytes. Require both independent reviews of the integrated candidate. |
| Proposed version and protected branches | Reconcile the reviewed changes with the actual target of each merge. | Required results and permissions for that target, including the owner's decision on the version proposal. An earlier integration commit cannot waive them. |
| Release commit | Follow the existing prepare and publish workflow. | Green CI and Package conformance on that commit, byte equality with the qualified archives and the separate first-publication confirmation. |

See [when to open CI](fixtures-and-end-to-end.md#when-to-open-ci).
For example, if packaging changes a peer range after the fixture run,
rebuild, identify the new archives and repeat the affected clean installs
and author journeys before accepting the candidate. Reuse unaffected
observations with their original scope. Do not promote an intermediate
private archive or select a product during this process.

### Decisions on the candidate

| Situation | Next step | Evidence that remains valid |
| --- | --- | --- |
| E1–E4 incomplete | Keep Host and Kit private. Prepare local documentation or example projects only | Completed observations for the same inputs stay labeled with their actual coverage |
| Installation needs a workspace path, undocumented peer or hidden import | Correct the package or example at its owner. Produce a new candidate and repeat affected consumers | Results for a different archive do not qualify this one |
| A fresh author cannot discover or use a supported point | Correct public types, generated example or diagnostic at the first wrong assumption. Repeat the affected task with a fresh author | Keep the original failure and correction count |
| A platform or profile was skipped | Report it explicitly. Do not advertise support or count a skipped required scenario as success | Unrelated platform evidence remains scoped |
| Version proposal approved, first upload still unconfirmed | Prepare archive identities and wait for the separate first-upload confirmation | The version decision does not confer publication authority |
| Registry response is ambiguous | Preserve the recorded archive, inspect the exact package and version through the existing release route, then reconcile | Do not build different bytes or promote while uncertain |

For each release decision retain the candidate commit, exact archive
identities, supported profiles, required results and unresolved limits
in the existing release record. Reuse prior evidence only when the inputs
and behavior it establishes still match. A later product supplies its own
admission, authority, recovery and compatibility evidence. Registry success
alone cannot approve a product or a more permissive trust profile.

## Boundaries

- Installed package checks will come from Engineering Foundation's `checkPackedSdk`, which its own plan
  delivers. CI will give it the exact archives to be published. This repository keeps the list of
  packages, its consumer programs and its fixture run. R1 does not wait for that function: the present
  packed checks remain until it is released, and there is no second general implementation.
- R1 moves to the current releases of Engineering Foundation, Stack Toolchain and Docs Protocol. It turns on
  control of suppressions and records other capabilities as not used now. Source coverage follows when lint covers all packages.
- A repeated publication downloads the archives from the GitHub Release, compares their digests and
  passes them as an artifact of the current run, because the shared publisher accepts only such.
- Plugins of other authors have their own releases; `kit` does not publish them.

## Failures

| Situation | Result |
| --- | --- |
| CI fails after building | Nothing is recorded or published |
| The rebuild differs | Nothing is recorded or published; the differing files are named |
| Publication stops halfway | The owner checks the registry and removes the upload intent of the stopped run. Then a new manual run on the same `main` commit takes the archives from the GitHub Release, builds only for comparison and publishes the missing packages |
| `main` has moved meanwhile | The shared publisher refuses old commits. The next version publishes the complete set; `latest` still points to the previous one |
| An upload has an unknown result | Existing rule: no automatic repeat, a person checks the registry first |
| Registry bytes differ | `latest` does not move |

## Work card

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| R1, step 1 | Upgrade, one version line, packing apart from tests, rebuild comparison, GitHub Release record, removal of rebinding | A shared release tool for other repositories, changes to the shared publisher | 300-600 |

The number counts new and changed lines. About 1,000-2,000 lines are deleted.

To measure first: whether two clean builds already give equal archives, above all the
WebAssembly solver. If not, the cause is fixed in the build. The comparison is not
weakened to "nearly equal".

## Checks

1. A change in tests only does not require a second commit with evidence.
2. The digest in npm equals the digest in `release.json` and of the tested archive.
3. A test that changes an archive during its run stops the release at the comparison.
4. A publication interrupted after the first package continues with the recorded bytes.
5. Only `publish` and `promote` have `id-token: write`; no job has both it and
   `contents: write`.
6. A breaking API change without a changeset and guide fails the pull request.
7. `host` and `kit` cannot be published before step 11.
8. A clean project installs the released set. From step 11 it also runs "Notes".
