---
id: ADR-0027
type: adr
status: accepted
owner: architecture/tooling
summary: Uses one version line, packs apart from tests, requires an equal clean rebuild and publishes the recorded archives, replacing manual evidence rebinding.
related:
  - ADR-0016
  - ADR-0017
  - ADR-0019
  - ADR-0020
approved_by: product-owner
accepted_at: 2026-12-25
---

# ADR-0027: Release Platform Packages From Checked Archives

## Context

ADR-0020 publishes archives that were qualified earlier and bound to digests stored in
the repository. The list of bound inputs includes tests, fixtures, tools and
workflows, so most changes make it stale and require a second commit by hand. The
plugin platform adds two packages and frequent releases.

## Decision

1. All packages of this repository share one version.
2. On `main` a job without tests packs the archives once. Tests install these archives.
   A second clean build without tests must give the same bytes; otherwise nothing is
   released.
3. The archives and `release.json` with their digests are stored in a GitHub Release
   before the first upload. A repeated run publishes the stored bytes and does not pack
   anew.
4. Only the jobs that call the reviewed npm publisher receive `id-token: write`. The
   workflow `npm-release.yml`, the environment `npm`, Trusted Publishing, provenance, the
   candidate tag, the check from the registry and promotion to `latest` remain.
5. `package-evidence-policy.json`, the records in `package-admissions` and the jobs
   `collect-evidence` and `package-admission` are removed. An accepted ADR still decides
   whether a package exists. The decision names the package. `package-catalog.json` keeps the
   closed identity list that Engineering Foundation reads, and `package-policy-catalog.json` says,
   for the same package identities, which checks apply, lists the features and says whether the
   package is released, so a new feature needs no new decision. The two lists must name exactly the
   same packages. An unreleased package is `private`. For `core`, `host` and `kit` the local rules for a scaffolded library, such as
   one entry point and files equal to the first plan, are replaced by the shared checks: source
   boundaries and public API of Engineering Foundation, the package of the Feature Module Standard, and for `host` the
   checks of Get Modular.
6. Released packages are one explicit list. `host` and `kit` enter it only after the
   complete fixture run of [ADR-0028](0028-qualify-the-plugin-platform-on-fixtures-before-applications.md).

### Replaced clauses

After acceptance this decision replaces exactly these clauses:

| Decision | Replaced | Remains |
| --- | --- | --- |
| ADR-0016, "Exact package admission" | The second paragraph's `independent-conformance` record and its verifier; the third paragraph about preparation before the first record and refusal without a record | Which packages exist, their owners and dependencies; checks on an independently installed consumer |
| ADR-0016, "Authenticated package evidence" | The whole section | - |
| ADR-0017, Context | "Authenticated source-bound evidence requirements" for each package | Separate installed checks for each package |
| ADR-0017, "Exact ordinary libraries" | The second paragraph about preparation before the first record | Which packages exist and why |
| ADR-0016, `package_ownership` | The `features` field of each package | Package name, path and kind |
| ADR-0017, `package_ownership` | The `features` field of each package | Package name, path and kind |
| ADR-0017, "Explicit WASM asset profile" | Only the binding of build inputs "to the authenticated source proof" | The profile, locked inputs, notices and licenses |
| ADR-0017, "Ownership and qualification" | The last two sentences, from "Provider evidence binds" | Installed archives, Node 24 and 26, Chromium and all named checks |
| ADR-0019, "Evidence and delivery" and Consequences | Binding "into the closed proof input"; "fresh package admission" | The native corpus and both Node runs |
| ADR-0020, "Scope" | "Individual packages published after admission evidence" | The five packages and the channel |
| ADR-0020, "Package identity" | The rule for "every cataloged package" applies to released packages; `host` and `kit` stay `private` until they enter the list | All fields of the identity |
| ADR-0020, "Exact bytes and channel" | Reverification of admissions and comparison with the evidence policy; "every package whose archive changed" becomes all packages | Never a fresh pack, success of both workflows on the commit, immutable versions, publisher, environment, interactive first upload |
| ADR-0020, "Shared-first placement" and Consequences | The reason "bind this repository's admission evidence"; the two-step admission | Reuse of the publisher, Foundation capability and Changesets |

## Consequences

- One pull request is enough for a release.
- Unchanged packages also receive a new version.
- Evidence lives in the GitHub Release and npm provenance, not in repository files, and
  does not expire with CI artifacts after 30 days.
- The build must be reproducible. This is new work for the WebAssembly solver if two
  builds differ today.
- If `main` moves during an interrupted release, the set is completed by the next
  version, because the publisher accepts only the current commit.
- Two equal builds show that tests did not change the archive. They do not show that the
  build dependencies are harmless.

## Rejected alternatives

- A script that rewrites the stored digests: automates work that is not needed.
- Packing in the test job, as today: test code could change the published bytes.
- Packing again for publication without comparison: the published bytes would not be the
  tested ones.
- Separate versions: applications would have to find compatible sets.
- A release tool shared by several repositories: no second repository has this need yet.
