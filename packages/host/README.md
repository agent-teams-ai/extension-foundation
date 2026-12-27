# @extension-foundation/host

The shared plugin Host of [ADR-0024](../../docs/decisions/0024-shared-plugin-host-and-six-actions.md).

`openHost` builds the shared Get Modular and native Effect graph. An application
supplies storage, plugin files, capabilities, rights, history and secrets; `oneOwner`
is the ready rights adapter for a personal application. Public Host and Area methods
return Promises. Feature ports use native Effect scopes internally. The package is
private and has not been published or admitted into a production application.

The `./testing` entry exports the memory storage, history and secret adapters and
the existing adapter conformance checks.

## Disposable headless trials

`@extension-foundation/host/trial` exports `runTrial` for an explicitly trusted local
project. The author-facing route is [Kit's headless trial](../kit/README.md#trying-a-packaged-plugin-without-an-application).
It reads exact plugin archives through the real Host package reader, installs them
only in fresh disposable memory, and uses `oneOwner`, real permission commands,
real calls, history and lifecycle cleanup. HTTP uses only validated plan responses.
An absent network answer refuses instead of reaching the production transport.

The same root has explicit narrow `network-send` and `schedule-source` inputs. The
production facade supplies the normal Node exchange and schedule loop. The trial
supplies a plan exchange and either a scoped one-tick source for default runs or
the normal loop under a test clock for explicit `after` steps. The fixed grid
never overlaps runs or catches up intervals missed while a run is in flight. A
collapsed advance can skip those repetitions; natural step-by-step scenarios
confirm actual completion before advancing again. Each tick still uses
the existing background admission, identity, history and cleanup. Test-clock code
lives only in the trial entry; `openHost` has no public clock or mock option.

This outer fixture adapter is recorded in the Host consumer profile. It is not a
new module graph, grant authority, update switch or resource lifetime owner. Native
`@get-modular/effect` remains the existing executor. The optional lifecycle kernel
adds no needed trial mechanism: LMU and the Host already own plugin generations and
cleanup. Declared ports follow the communication catalog's A1, C1, C2, C11 and E1
patterns; pure plan/report helpers remain static functions.

Trial responses contain no Effect types. Session permissions are explicit simulated
approvals in disposable storage; ask mode grants nothing, and operations are never
replayed automatically after refusal. Cooperative project execution is not hostile
code containment. See [the current consumer profile](../../architecture/host-consumer-profile.json)
for the retained standard pin and pending qualification status.
