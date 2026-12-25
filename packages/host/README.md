# @extension-foundation/host

The shared plugin Host of [ADR-0024](../../docs/decisions/0024-shared-plugin-host-and-six-actions.md).

Besides the ports, the package starts, calls and stops plugin instances (`running` and `plugin-instance`).
There is no storage, action routing or Host root yet, and it is not published. The root exports only the types an application implements: storage, plugin files, capabilities and
the calling subject. Ports between the modules of the Host return Effect and are not part of the root.
