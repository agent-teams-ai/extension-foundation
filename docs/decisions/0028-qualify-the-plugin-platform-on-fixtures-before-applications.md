---
id: ADR-0028
type: adr
status: accepted
owner: architecture
summary: Records the owner's direction to finish the plugin platform on fixture applications and end-to-end checks before connecting real applications.
related:
  - ADR-0024
approved_by: product-owner
accepted_at: 2026-12-25
---

# ADR-0028: Qualify The Plugin Platform On Fixtures Before Applications

## Context

The organization usually checks a shared library on one real consumer in the same
delivery. On 2026-12-25 the owner chose another order for the plugin platform: test all
plugin scenarios in artificial projects and fixtures, where more variants are possible,
with end-to-end checks; connect applications only after everything is done and checked.
Many applications are waiting, not one.

## Decision

1. The first consumers are four fixture applications and the plugins listed in the
   [fixture plan](../architecture/plugin-platform/fixtures-and-end-to-end.md).
2. They install packages as an outside project does.
3. Before the contract is fixed, three waiting applications are mapped to it on paper.
4. The first real application starts after the exit criteria pass and the owner
   chooses it.
5. Until then packages stay on `0.x` and no production readiness is claimed.

This exception covers only the plugin platform.

## Consequences

- Failures, restarts and hostile plugins can be tested without risk to users.
- Real load, habits and old code are seen later, so the first application may still
  change the contract.

## Rejected alternatives

- Start with one real application: its special cases would shape the platform.
- Unit tests alone: they do not show the whole journey.
