import { Type } from "typebox"
import { defineNeeds, defineOperation, type Ctx } from "../../../../../src/features/contract/index.ts"
import { listContacts, readContact } from "./contract.ts"
export const needs = defineNeeds(readContact, listContacts)
export async function names(ctx: Ctx<{ needs: typeof needs }>) {
  const first: string = (await ctx.contacts.read({ id: "1" })).name
  const all = await ctx.contacts.list({})
  return [first, ...(all.complete ? all.items : all.visible).map(c => c.name)]
}
export const greet = defineOperation("acme/contacts/greet", {
  input: Type.Object({ contactId: Type.String() }), output: Type.Null(),
  uses: [readContact.on({ id: "contactId" }), listContacts],
})
// a request that touches no object needs no `.on`
export const ping = defineOperation("acme/contacts/ping", { input: Type.Object({}), output: Type.Null(), allow: ["handle"], object: "none" })
export const pinger = defineOperation("acme/contacts/pinger", { input: Type.Object({}), output: Type.Null(), uses: [ping] })
