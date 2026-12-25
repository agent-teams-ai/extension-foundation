---
id: ADR-0029
type: adr
status: accepted
owner: architecture
summary: Plugin logic is operations and declared state without a page or application; views and connectors are replaceable, and the logic also runs without the plugin system.
related:
  - ADR-0024
  - ADR-0026
approved_by: product-owner
accepted_at: 2026-12-25
---

# ADR-0029: Separate Plugin Logic From Views

## Context

The owner wants authors to write the logic of a plugin once and adapt its view to different
applications, also to those without our plugin system. The plan had several kinds of views, but logic was tied to the capabilities of one application, and stored data had
no declared shape that a view could watch.

## Decision

1. Logic is a set of operations and declared state. It imports only `core`. It has no page,
   framework, application or Host.
2. State is declared with `defineState` and written only by logic. Views read, watch and
   call operations. It replaces untyped plugin storage.
3. What a universal plugin needs from an application is its own operation, opened with
   `allow: ["handle"]`. A connector answers it: in the plugin, in the application or in a
   plugin of a third author. No new mechanism is added. A foreign connector needs a grant
   ([ADR-0025](0025-durable-plugin-needs-and-application-owned-permissions.md)).
4. A contribution may have several views, best first. The Host uses the first that works. One
   view made of standard components fits all applications, also on a phone
   ([ADR-0026](0026-plugin-interface-for-any-component-library.md)).
5. An application publishes one small package with semantic versions: places, capabilities,
   theme and declarations of its special components. It contains no component code.
6. `core/run` runs the same logic without a Host. The Host uses the same runner. It gives no
   permissions, extension or installation, and the documentation says so.
7. The separation is optional. A plugin for one application may stay one file.

## Consequences

- One tested behavior serves web, phone, terminal, agents and ordinary programs.
- Every application still needs a connector, but no view of its own.
- Authors declare each stored record.

## Rejected alternatives

- One visual language for everything: it grows into another framework, and complex screens
  still do not fit.
- One web component for all applications: it looks foreign and does not work on a phone.
- A separate package for logic, each view and each connector: too much for a small plugin.
  Entries of one package are enough until somebody releases them separately.
- A ready list of common contracts such as tasks or documents: applications give the same
  words different meaning. A shared contract appears with the second plugin that needs it.
- The complete internal component library as a plugin contract: each of its changes would
  break plugins.
