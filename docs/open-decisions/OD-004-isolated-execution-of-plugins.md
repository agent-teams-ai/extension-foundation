---
id: OD-004
type: open-decision
status: open
owner: architecture/security
summary: Which isolation should run plugins from unknown authors, for each part of a plugin and each kind of application.
related:
  - ADR-0011
  - ADR-0024
  - OD-003
---

# OD-004: Isolated Execution Of Plugins

## Question

Plugins run inside the application. Which way of running should protect applications
from unknown authors, and when is it required?

The owner deferred this choice on 2026-12-25. Author syntax and the start port are
prepared so that the choice does not require rewriting plugins; see
[execution](../architecture/plugin-platform/execution-and-isolation.md).

## Options

| Option | Suits | Known | Unknown |
| --- | --- | --- | --- |
| Sandboxed frame | Components, logic while the page is open | Page and storage closed in three browsers | Complete network closure, phones |
| QuickJS in WebAssembly | Logic and background work without Node | Loop and memory stopped in a probe with a capped module | Windows, Linux, Electron, escape attempts |
| Separate process with an operating system sandbox | npm packages, other languages, desktop | Strong when the system supports it | Differences between systems, tool maturity |
| Deno process | TypeScript with file and network rules | About 100 MB; the memory limit did not work in a probe | Whether it is better than the previous option |
| Container, gVisor or microVM | Shared server with foreign code | Established | Operation cost; not for desktop |
| Hosted sandbox | Server without own infrastructure | Little operation work | Price, dependency, no offline work |

Size in lines, days and the three scores for each option are added when the choice is prepared.

Not accepted as a boundary: `node:vm`, `vm2`, Node permissions, worker threads and
Electron `utilityProcess`. `isolated-vm` is not planned.

## Measured facts

One Apple Silicon Mac, December 2026; small artificial plugins.

- A worker thread allocated 640 MB with a 64 MB limit. QuickJS with a capped module
  stopped.
- A call took about 4 microseconds in process, 0.5 ms in QuickJS and 1 ms in a worker.
- In a sandboxed frame the content policy closed requests, images, forms and windows.
  Navigation of the frame itself was closed only by `frame-src` of the parent page.
  WebRTC still sent packets in Chromium and WebKit until its functions were removed.
- An endless loop in a frame froze the whole page in Firefox and WebKit, but not in
  Chromium.
- `Intl` is absent in QuickJS.

## When to decide

The earlier of: a shared server accepts plugins of its users, or a catalog offers
plugins of unknown authors. Until then the application's owner installs plugins that
they trust.

## Needed before a decision

1. The hostile fixture against each candidate on the target systems.
2. Whether one plugin may use different options for its component and logic.
3. Who chooses the option on a shared server.
4. Memory and start time with 20, 100 and 200 plugins.
5. An independent security review of the chosen option.
