import type { Area, Subject } from "../../src/index.ts"
import type { AreaCommands } from "../../src/features/commands/contracts/commands.ts"

declare const internal: AreaCommands
declare const external: Area
declare const by: Subject

void internal.call("app/example/read", {}, { by })
void internal.call("app/example/read", {}, { by, open: [], expected: { input: "{}", output: "{}" } })
// @ts-expect-error the previous positional actor is not a grouped internal context
void internal.call("app/example/read", {}, by)
// @ts-expect-error an internal call always names its actor
void internal.call("app/example/read", {}, { open: [] })
void external.call("app/example/read", {}, by)
void external.call("app/example/read", {}, by, { open: [] })
