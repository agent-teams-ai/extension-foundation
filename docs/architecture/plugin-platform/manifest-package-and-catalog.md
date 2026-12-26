---
id: architecture.plugin-platform-manifest-package-and-catalog
type: architecture
status: proposed
owner: architecture
summary: Generated manifest, one package with several parts, contract packages, schema-based compatibility, per-plugin limits and the later catalog.
related:
  - ADR-0024
  - ADR-0004
  - ADR-0018
  - ADR-0021
---

# Plugin Manifest, Package And Catalog

## Purpose

The Host, the planner, the installation page and the tools read one generated
file. The author never repeats in it what the code already says.

## Manifest

`kit` builds it from `definePlugin`, `definePoint` and `defineNeeds`. The Host
trusts the manifest, not the running code, and refuses code that does not match.

| Part | Contents |
| --- | --- |
| `format` | Major version of the format, now 1. A Host refuses a version it does not know |
| Identity | Plugin ID, version, title, `core` version used to build; publisher and icon come with M7 |
| `contributes` | Action, place, contribution ID, fields, file with code, needs of this contribution |
| `needs` | One row for each needed ID with its contract fingerprint, and `optional` when every use is optional. Limits, objects and reasons stay in `uses` |
| `opens` | Places, operations and events with JSON Schema, allowed actions and inner `uses` with `on` |
| `requires` | Other plugins, derived by `kit` from needs that refer to their contracts: plugin ID, version range of the installed contract package, contributions that need it, and `optional` if all these needs are optional. The author does not write it |
| `settings` | Schema of user settings; for a secret, `sendTo` with addresses or `{ setting }` |
| `state` | Records with schema, key, `for` with its object, lifetime and whether others may read them; names of migration steps |
| `views` | For each contribution the views in order: form, built files, accepted range of React, whether it uses HTML, special components |
| `environment` | Environment features found in the built code. Empty means unexamined until the deferred execution work, never proof of portability |
| `files` | Every file with its digest and purpose: logic, view, style, asset |

Reading rules, so that the format can grow:

- An unknown field is ignored and reported as a diagnostic, except below.
- Inside `needs`, `uses` of a contribution, `only`, `sendTo` and `opens.uses` an unknown key refuses the plugin. It
  may be a limit that this Host cannot enforce, and ignoring it would silently give more
  than the author asked for.
- A field may be marked `critical` by the builder. A Host that does not know a
  critical field refuses the plugin with a clear message.
- A missing field means "not stated". The Host then chooses the stricter
  treatment. It never reads silence as permission.
- The format changes by rebuilding, not by editing plugin source.

Schemas are TypeBox, which is already JSON Schema. A schema from another author is
accepted only from a short list of keywords and within a size limit. `pattern` and
external `$ref` are refused: the first can hang a process, the second fails
silently. Only `Value.Check` or `Schema.Check` are used. `Compile` is forbidden
because it calls `new Function`.

## Package

- One plugin is one package with several parts and one digest. Logic and view are
  separate files and share no memory.
- Dependencies are bundled. Installation runs no scripts.
- Sources: a file, a URL, an npm package, an OCI registry. All pass the same
  checks. A local file works on every operating system without a registry.
- The signature is checked at installation. At start the digest is compared.
  Signature checks take about 0.36 seconds each, so doing them at every start
  would block an application with many plugins.
- A file is loaded when its contribution is first needed. Titles and menus come
  from the manifest and start no code.

### One structural decision

H1 places the deterministic checks beside EF core's package layout.
Both the Kit archive reader and the Host entry gate apply them before
a map can hide duplicate entries. Check normalized file/directory claims,
entry kind, portable path, case collisions, count and byte limits while
reading. Then verify canonical manifest bytes, declared inventory,
sizes, digests, package name and version and forbidden package metadata.
No dependency on Host from Kit. Keep Node, tar, file IO and hashing adapters
outside the pure rules. Signature, catalog and installation policy remain
separate from structural validity.

Use one corpus with an accepted minimal package and each conflicting
case. Require the same structural result from `use` and Host preview.
An unreadable package cannot produce a contract dependency. The portable
browser entry must stay independent of Node.

## Contract package

A plugin that opens places or operations publishes a small second package with
IDs, schemas and types, and no implementation. This follows the organization
standard for independently consumed contracts. `kit` generates it; the author does
not maintain it.

- `kit use acme/projects` adds that package. For a local plugin without a
  published package it writes the same files from the manifest.
- Generated files record the contract fingerprint. From step 10 `kit check` reports a difference in files that `kit use` wrote for a local plugin (`contract-outdated`): it generates them again in memory and compares the bytes.
- A plugin that opens nothing has no second package.

For local contracts encode owner and plugin as distinct portable segments
with an exact validated version and immutable bytes. The IDs `acme-p/test`
and `acme/p-test` must never select the same archive. A second request with
identical bytes is a no-op. Conflicting bytes at an occupied identity require
a visible conflict. Stage exclusively owned temporary files beside their
destination, publish the archive first, and serialize manifest edits or
retry against the current file. Keep unrelated files and dependencies.

## Compatibility

The author writes no contract revisions. `kit` compares schemas.

| Change by the owner | Effect on others |
| --- | --- |
| New optional input field, new output field, new place | None |
| Removed or renamed field, new required input, narrower type | Only users of that place or operation |
| Renamed place or capability with `renamedFrom` | None; the Host maps the old name. Only inside the own namespace: `acme/projects` cannot claim an old name of `bob/history` or of the application, because grants follow the name |
| Changed meaning | A new name is required; reviewers reject reuse of the old one |

Before an update the Host lists the contributions that would stop. Only used
places are compared, not version numbers. One version of a plugin is active in one
application; if two dependents need incompatible contracts, one works and the
other waits with a reason.

## Limits

Limits apply to one plugin. The number of plugins has no global limit in the
format.

| Today | Change |
| --- | --- |
| Catalog refuses more than 128 rows | One record per plugin, read on demand; comes with the later catalog |
| Planner accepts 65,536 bytes for the whole set | Limit per manifest; the planner reads only the affected chain |
| `core` accepts 64 points and 64 bindings per call | Limit per plugin |

Target: 1,000 installed plugins, of which 200 are connected. The organization's
target of 10,000-100,000 published plugins concerns the later catalog, because an
application reads only installed plugins.

## Check before installation

Shown to the user: author, source, what the plugin can do, what changed since the
installed version, known vulnerabilities from OSV. An external scanner connects
through one port and only advises. Blocked digests come from the source and from
the application.

## Later: catalog

Plugins install from a file, URL or npm without any catalog. A catalog is not built now.

Direction to work out later: a **headless catalog**. Its common logic, such as search,
versions, installation, updates and trust information, is one library; each application
draws its own pages. Prepared now: one record per plugin, stable names, a source port, and
in the manifest a list of supported applications and places.

Open questions:

1. One catalog for all applications, one per application, or one with sections.
2. How plugins of different applications are separated, and how a plugin for several
   applications is shown.
3. What is common and what an application may change.
4. Who reviews and removes plugins and answers for a harmful one.
5. Private company catalogs, ratings and payment.

The accepted authority and trust decisions (ADR-0003 to ADR-0005) remain.

## Work cards

| Card | Result | Out of scope | Lines |
| --- | --- | --- | ---: |
| M1, step 2 | Manifest schema, reading rules, allowed schema keywords | Packing | 350-600 |
| M2, step 2 | Planner input from manifests, compatibility by schema, limits per plugin | New solver | 700-1,200 |
| M3, step 3 | Package of parts, digest, local file and npm sources | Catalog service | 250-450 |
| M4, step 3 | Generating the contract package, the same bytes for the same manifest | Other languages | 100-150 |
| M6, step 10 | Contract files for a local plugin, used by `kit use`, and their comparison in `kit check` (`contract-outdated`) | Other languages | 50-100 |
| M5, later | OSV check, scanner port, blocked digests | Own scanner | 200-400 |

## Checks

1. A manifest with an unknown field installs; one with an unknown critical field is
   refused with its name.
2. Code that contributes something absent from the manifest does not start.
3. Removing a used field names exactly the affected plugins before the update.
4. The [scale budgets](fixtures-and-end-to-end.md#scale) hold with 1,000 plugins, 200 of
   them connected.
5. A package with an install script, a second digest or an unlisted file is
   refused.
6. A foreign schema with `pattern`, external `$ref` or excessive size is refused.
7. An unknown key in `only` or `sendTo`, and a `renamedFrom` from another namespace, refuse
   the plugin before installation.
