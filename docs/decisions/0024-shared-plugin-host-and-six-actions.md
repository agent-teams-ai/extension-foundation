---
id: ADR-0024
type: adr
status: accepted
owner: architecture
summary: Adds a shared Host engine and author kit, one generated manifest and six typed actions, and replaces hand-written contribution revisions.
related:
  - ADR-0011
  - ADR-0015
  - ADR-0016
  - ADR-0021
  - ADR-0022
approved_by: product-owner
accepted_at: 2026-12-25
package_ownership:
  - package_id: extension.host
    package_name: "@extension-foundation/host"
    package_path: packages/host
    semantic_classification: ordinary-library
    features: [installations, plugin-instance, running, access, actions, calls]
---

# ADR-0024: Shared Plugin Host And Six Actions

<!-- cspell:words hookable -->

## Context

Several applications wait for plugins. The repository has libraries for
contributions, artifacts, catalogs and planning, but no reusable Host. The TEST Host
is tied to one example. Authors write point and contract revisions by hand, twice.
The word `decorate` covers two different things, and refusing an operation has no
word at all.

The owner's direction of 2026-12-25: a foundation for any application, plugins that
extend plugins without a depth limit, simple author syntax, and a breaking change now
rather than a later rewrite.

## Decision

1. Two new packages: `@extension-foundation/host` for applications and
   `@extension-foundation/kit` for authors. `core` holds the author contract.
2. `definePlugin`, `definePoint`, `defineOperation`, `defineState`, `defineCapability` and
   `defineNeeds` are the only author route, also for the application's own
   contributions.
3. `kit` generates the manifest. The Host, planner and tools read it. A plugin that
   opens places also has a generated contract package.
4. Six actions: `add`, `change`, `check`, `wrap`, `replace`, `observe`, with one
   execution order. Permissions are decided before the first of them runs. Only `check`
   stops, only `replace` substitutes. A failed wrapper stops an operation that sends data
   or starts programs.
5. Compatibility compares schemas of used places. Authors write no revisions. This
   replaces the contribution coordinates of ADR-0016, ADR-0021 and ADR-0022 in place,
   without a second route. Their trust, whole-manifest refusal and frozen snapshot
   rules remain.
6. The Host is composed with Get Modular and its Effect adapter; browser client parts
   use plain Get Modular. Effect does not appear in public types. Live Module Updates
   owns the switch of generations; the Host stores its state. A running plugin is one build of a
   prepared Get Modular layer in its own Effect scope, and Live Module Updates alone closes that
   scope. `artifact-planner` alone selects versions.
7. A relation graph on `effect/Graph`, behind an own port, explains links. It selects
   nothing.
8. Only the package `host` imports Get Modular. This replaces, for `host` alone, the sentence of
   ADR-0015 that this repository does not import its core. The other packages keep that rule, and
   Get Modular still knows nothing about plugins.
9. `host` adopts the Get Modular Consumer Module Standard from its first module: a profile with the
   pinned revision, one composition root, descriptors, declarations, groups, an independent list of
   expected bindings and blocking checks. `kit` is an ordinary program with static imports and is
   recorded as not adopted; this is reviewed when `kit try` starts a Host. The same change moves the
   profile of the Feature Module Standard to version 1.1, which describes composition contracts.
10. `core/run` is a separate entry point of `core`, not a package: it is small, has no dependencies and
   changes together with the contract. The root of `core` does not import it, and a check proves this.
   Ports that an application implements are types of `host`, because only an application that installs
   `host` needs them.

This decision admits no production Host. ADR-0011 remains the floor for one.
This decision is accepted in the change that creates host, with its ownership metadata.
The ownership of kit comes with its own short decision in the change that creates it.

## Consequences

- Applications supply places, capabilities, storage and components instead of writing
  a Host.
- `core`, the planner input, fixtures and the migration guide change together.
- The engine depends on Effect and on one unstable Effect module behind an adapter.
- Native Effect modules cannot use `smoke` and `isolate` of the conformance kit until Get Modular
  offers them. The profile records this as one temporary exception.

## Rejected alternatives

- A Host in each application: the same recovery and permission code several times.
- Authors declare "before" and "after": authors do not know each other.
- `tapable` or `hookable` as the base: planning, permissions and explanation would
  still be ours.
- A Promise composition of the Host with Effect inside modules: the ready test tools would work,
  but typed construction errors and one kind of scope would be lost.
- Installed plugins as Get Modular rows: one broken plugin would reject the whole
  composition, and mutual extension would be a cycle.
