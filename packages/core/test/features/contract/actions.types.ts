import { Type } from "typebox"
import type { Ctx } from "../../../src/features/contract/index.ts"
import { defineReadableState, defineState } from "../../../src/features/contract/index.ts"
import { defineItem, defineOperation, definePoint, menuAction } from "../../../src/features/contract/index.ts"

const menu = definePoint("a/b/menu", { kind: menuAction, input: Type.Object({ item: Type.String(), count: Type.Number() }) })
const operation = defineOperation("a/b/open", { input: Type.Object({ id: Type.String(), title: Type.String() }), output: Type.Null() })
menu.add("open", { title: "Open", run: operation, input: { id: "item" } })
// @ts-expect-error mapped incoming field is absent from the operation
menu.add("unknown", { title: "Unknown", run: operation, input: { other: "item" } })
// @ts-expect-error incoming number does not fit the operation's string
menu.add("wrong-type", { title: "Wrong", run: operation, input: { id: "count" } })
// @ts-expect-error the unmapped place fields do not fit the operation
menu.add("unmapped", { title: "Wrong", run: operation })
// @ts-expect-error an action has no view
menu.add("view", { title: "View", run: operation, input: { id: "item" }, view: async () => ({ default: () => null }) })
// @ts-expect-error items belong to view places, not actions
void defineItem(menu, "a/b/item", { allow: ["change"] })

const state = defineState("a/b/state", { value: Type.String(), initial: "" })
declare const ctx: Ctx<{ place: import("../../../src/features/contract/index.ts").Place<{ item: string }, { title: string }> }>
// @ts-expect-error a view never receives state writes
ctx.state(state).set("forbidden")

const union = definePoint("a/b/union", { kind: menuAction, input: Type.Union([
  Type.Object({ kind: Type.Literal("a"), extra: Type.String() }),
  Type.Object({ kind: Type.Literal("b"), other: Type.Number() }),
]) })
const common = defineOperation("a/b/common", { input: Type.Object({ kind: Type.Union([Type.Literal("a"), Type.Literal("b")]) }), output: Type.Null() })
// @ts-expect-error every union member's fields must fit, not only the intersection of keys
union.add("unsafe", { title: "Unsafe", run: common })
union.add("mapped", { title: "Mapped", run: common, input: { kind: "kind" } })

// @ts-expect-error foreign state needs its public initial value before its first authorized reply
defineReadableState("a/b/no-default", { value: Type.String() })
// @ts-expect-error the public default must fit the declared state value
defineReadableState("a/b/bad-default", { value: Type.String(), initial: 0 })

const publicState = defineReadableState("a/b/public-default", { value: Type.String(), initial: "ready" })
// @ts-expect-error a readable state's public initial value is immutable
publicState.initial = "changed"
