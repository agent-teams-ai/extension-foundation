# @extension-foundation/core

## 0.1.0

### Minor Changes

- First public npm release: exact package identity, Apache-2.0 license,
  repository and supported Node versions. No earlier version was public.
  The initial upload uses the owner bootstrap without npm provenance; later
  versions use the trusted publisher.
- Private archive migration: the selected core uses receiver-free owner
  predicates and recursively readonly admitted payloads, and attributes
  schema-2 single-entry refusals without exposing payloads or exceptions.
  Bind receiver-dependent methods, edit author-owned data rather than the
  admitted snapshot, and narrow batch versus entry failures. Schema-1 failure
  remains reason-only. The serialized carrier's revisions are independent of
  the package version.
- `contributionsForBinding` selects exact admitted bindings without running
  validation again. `PointContributionFor<Point>` derives the author carrier
  from the same literal owner descriptor as the readonly selected type.
  Recompile against the exact selected release; do not assume older private
  `0.0.0` archives have an identical API.
