---
id: qualification.host-and-kit-release-eligibility
type: qualification
status: active
owner: architecture/tooling
summary: E5 release-eligibility record for the published 0.3.0 Host and Kit packages, with the conditions that hold, the byte-bound evidence still missing and the owner of each open gate.
related:
  - ADR-0033
  - ADR-0027
  - ADR-0020
---

# Host and Kit release eligibility (E5)

## Scope

E5 asks whether the platform packages are ready for publication: the release list,
API baselines, changelogs, the documents for an outside reader and the packed checks
of the exact archives. [ADR-0033](../decisions/0033-intermediate-public-release-of-host-and-kit.md)
then published the Host and the Kit with the five libraries in the intermediate
`0.3.0` release, so this record separates two questions:

- which E5 conditions the repository meets now;
- which evidence is still bound to earlier, unreleased archives and who owns it.

The complete E5 card lives outside this repository
(`plugin-architect-brief/cards-en/STEP-11.md`); this page records only what was
observed here. It is a record, not a dependency declaration or a publication
decision.

## Release state observed 2027-01-02

`main` `9993c5b5` has seven released packages: `core`, `catalog`, `node-catalog`,
`node-artifact`, `artifact-planner`, `host` and `kit` are `released: true` in
[the policy catalog](../../architecture/package-policy-catalog.json), share the
Changesets fixed group and carry one version, `0.3.0`. Neither Host nor Kit declares
`private`; both keep `react` and `react-dom` as optional peer ranges.

The registry answers for all seven identities. The archives published as `0.3.0`
(sha256, taken from npm on 2027-01-02) are:

| Package | Published `0.3.0` archive sha256 |
| --- | --- |
| `core` | `3e29fae42d7837439514d09d26af44d580b11714d06b64960b25328d48b5e6d1` |
| `catalog` | `492a70fbd6d8e48029902f77e26334eec0a72a50a594a971c1eba0b2931db05c` |
| `node-catalog` | `e732f2bff875fedf697f697937e498e95b953d491b313042ca05a500fe22f3cf` |
| `node-artifact` | `2066caceb95f340717b29662602a21b6308795a72b30dc2cbacc15e57db799e6` |
| `artifact-planner` | `7cb37cc0043789c787f3c6d404c2e6988a626e3ce3471b7f223bab6eb9ca5d9b` |
| `host` | `a9b6ca3dbc6c7dc29269ba694df8215f11ea0b975933abf34d0bf680c0528168` |
| `kit` | `c336117e25a4c7fff6ec0d2e6399028b729d0709180b55d94c97648aa07e663d` |

`core`, `artifact-planner` and `host` differ from the archives packed at
`898bcd61` before the release; the other four are byte-identical. Evidence taken
on the pre-release archives therefore does not transfer to these bytes.

## E5 conditions

| Condition | Observed | Status |
| --- | --- | --- |
| `private` removed, one version line, common `0.3.0` | All seven manifests; [package releases](../architecture/package-releases.md) | held |
| Host and Kit in the release list | [qualification profile](../../architecture/checks/plugin-qualification/qualification-profile.ts) reads the policy catalog; `tests/npm-release.test.ts` and `tests/release-owned-files.test.ts` compare both lists | held |
| API baselines for Host and Kit | Added in this change: `architecture/public-api/host.json` (seven entry points) and `architecture/public-api/kit.json`; the check passes with the seven packages configured | held |
| Changelogs and license | `CHANGELOG.md` and `LICENSE` exist in all seven packages; `0.3.0` has a Changesets entry in each | held |
| First baseline admitted without a version bump | `release-owned-files.ts` admits a package's first baseline once; later edits still need the package version | held |
| Kit templates name the released versions | The templates named `0.2.0` after the release and the Kit suite failed on `main`; they now read the Kit's own version | held |
| Registry check names the released packages | `verify-registry.ts` asserted five packages; it now compares `release.json` with the release list | held |
| Packed checks of the exact archives | The conformance workflow installs and runs the five libraries; the `host` and `kit` qualification entries have no packed steps and nothing runs `create` → `check` → `try` → `pack` from registry archives | open |
| Documents for an outside reader | [Consumer project](../architecture/consumer-project.md), the [Host](../../packages/host/README.md), [Kit](../../packages/kit/README.md) and [Core](../../packages/core/README.md) guides exist. "Add plugins to your application" for a server with a page, a desktop program and a program without an interface, permissions for an author and the refusal-code list are not written | open |
| Every code sample is a file compiled by CI | The consumer guide's commands run by hand; no CI step compiles its samples | open |
| E5 eligibility decided from E1–E4, H1–H5, D6, I7, I8a–c, K2b/c | Those results were observed on pre-release Host archives (`5ad25fa3`-generation), not on the `0.3.0` bytes above | open |

## Outstanding gates and owners

| Gate | Remaining work | Owner |
| --- | --- | --- |
| Packed conformance of the published archives | Install the seven `0.3.0` archives in clean projects on Linux, macOS and Windows with npm, pnpm, Yarn and Bun; type-check; run the Host in Node, `host/client` and `host/dom` in a page and the Kit `create` → `check` → `try` → `pack`; add the missing `host` and `kit` steps to `package-conformance.yml` | release tooling; owner decides the reference systems |
| E1–E4, H1–H5, D6, I7, I8a–c, K2b/c on the `0.3.0` bytes | Re-observe the fixture proofs on the published archives, or record that the owner accepts the pre-release results | plugin integration |
| Documents an author needs | "Add plugins to your application" for the three shapes, permissions explained for an author, the refusal-code list and the limits of this release | architecture documentation |
| E6: two independent authors | Two fresh agents that have no access to this repository, same three tasks, the `0.3.0` archives and the documents. Synthetic shape recorded in [the E6 record](e6-independent-author-0.3.0.md): both authors passed the three tasks, with corrections listed there; formal closure needs the document corrections and a repeat pass | team lead; owner |
| E7: independent review and publication recovery | Two read-only reviews of the whole Host path; recovery instructions for a partial upload; the clean registry install and first-plugin run after promotion | reviewer the owner selects; owner |

## Boundaries

Nothing here authorizes another publication, a version bump or product adoption.
The `0.3.0` release stays an intermediate release under ADR-0033; a stable public
plugin SPI and a production Host need their own decision.
