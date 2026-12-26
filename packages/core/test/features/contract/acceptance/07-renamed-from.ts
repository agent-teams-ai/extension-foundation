import { defineCapability, defineEvent, defineItem, defineOperation, definePoint, defineState, tab } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"

const input = Type.Object({})
const place = definePoint("a/b/tabs", { kind: tab, input, renamedFrom: ["a/b/old-tabs"] })
defineItem(place, "a/b/item", { allow: [], renamedFrom: ["a/b/old-item"] })
defineOperation("a/b/save", { input, output: Type.Null(), renamedFrom: ["a/b/store"] })
defineEvent("a/b-saved", { data: input, renamedFrom: ["a/b-stored"] })
defineState("a/b/count", { value: Type.Integer(), initial: 0, renamedFrom: ["a/b/number"] })
defineCapability("a/b.read", { input, output: Type.Null(), effect: "read", renamedFrom: ["a/b.get"] })

// A name outside the own namespace is refused when the manifest is built: types do not know the owner.
// @ts-expect-error a list of names
definePoint("a/b/c", { kind: tab, input, renamedFrom: "a/b/d" })
// @ts-expect-error a full name
defineOperation("a/b/c", { input, output: Type.Null(), renamedFrom: ["store"] })
