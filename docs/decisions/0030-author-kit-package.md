---
id: ADR-0030
type: adr
status: accepted
owner: architecture
summary: Admits the author kit package of plugins with its packing of a plugin package and its contract packages.
related:
  - ADR-0024
approved_by: product-owner
accepted_at: 2026-12-26
package_ownership:
  - package_id: extension.kit
    package_name: "@extension-foundation/kit"
    package_path: packages/kit
    semantic_classification: ordinary-library
    features: [packing]
---

# ADR-0030: Author Kit Package

## Context

[ADR-0024](0024-shared-plugin-host-and-six-actions.md) names `@extension-foundation/kit` for authors and says that
its ownership comes with its own decision in the change that creates it. Packing a plugin and generating its
contract package are the first work of the kit.

## Decision

1. `@extension-foundation/kit` owns the author tools. Its first feature, `packing`, writes a plugin package and the
   contract package of a manifest.
2. The kit imports `core` and no Host. It is an ordinary program with static imports and is not composed with Get
   Modular.
3. It is private and not released until the plugin platform is qualified on fixtures
   ([ADR-0028](0028-qualify-the-plugin-platform-on-fixtures-before-applications.md)).

## Consequences

- The Host reads packages with its own checks and trusts nothing the kit wrote.
- The same manifest gives the same contract bytes, so a check can compare them.

## Rejected alternatives

- Packing inside the Host: an author would need the Host to build a plugin.
- Packing inside `core`: it needs a tar library and Node, which `core` does not have.
