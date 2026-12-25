import { Type } from "typebox"
import { defineCapability, defineObject, listed } from "../../../../../src/features/contract/index.ts"
export const Contact = Type.Object({ id: Type.String(), revision: Type.String(), name: Type.String() })

export const contact = defineObject("acme/contact")

export const readContact = defineCapability("acme/contacts.read", {
  input: Type.Object({ id: Type.String() }),
  output: Contact,
  effect: "read",
  object: contact.from({ id: "id" }),
  returns: contact.from({ id: "id", revision: "revision" }),
})
export const listContacts = defineCapability("acme/contacts.list", {
  input: Type.Object({}),
  output: listed(Contact),
  effect: "read",
  returns: contact.from({ id: "id", revision: "revision" }),
})
