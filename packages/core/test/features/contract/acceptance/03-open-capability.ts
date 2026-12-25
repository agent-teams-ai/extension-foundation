import { defineNeeds, defineOperation } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"
import { http } from "./fixtures.ts"

defineNeeds(http.request.with({ only: { to: ["https://api.github.com"] } }))
// An address that the user types is a reference to a setting.
defineNeeds(http.request.with({ only: { to: [{ setting: "serverUrl" }] } }))
defineNeeds(http.request.on("every").with({ only: { to: [] } }))
defineNeeds(http.request.with({ only: { to: [] } }).with({ why: "x" }))

// @ts-expect-error the bare capability is not a need
defineNeeds(http.request)
// @ts-expect-error also after `with({ why })`
defineNeeds(http.request.with({ why: "x" }))
// @ts-expect-error also after `on`
defineNeeds(http.request.on("every"))
// @ts-expect-error nor as an inner need of an operation
defineOperation("a/b/c", { input: Type.Object({}), output: Type.Null(), uses: [http.request.with({ why: "x" })] })
// @ts-expect-error a limit follows the schema of the owner
http.request.with({ only: { to: [1] } })
