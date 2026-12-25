import type { Static, TSchema } from "typebox"
import { schemas, type Props } from "./properties.ts"
import { card, form, image, section, status, table, tabs } from "./unfold.ts"

export type Kind =
  | "stack" | "row" | "text" | "action" | "field" | "list"
  | "section" | "card" | "form" | "tabs" | "table" | "image" | "status"

/** A standard component as data. The content of a text is its `children` property, of a container its `children`. */
export interface Node { readonly kind: Kind; readonly props: object; readonly children?: readonly Node[] }

export interface ComponentDescription<P = unknown> {
  readonly kind: Kind | (string & {})
  readonly props: TSchema
  /** Base kinds that show the same. A container receives its content as `props.children`, a list of nodes. */
  readonly unfold?: (props: P) => Node
}

const describe = <P>(kind: Kind, props: TSchema, unfold?: (props: P) => Node): ComponentDescription<P> =>
  Object.freeze({ kind, props, ...(unfold && { unfold }) })

export const components: { readonly [K in Kind]: ComponentDescription } = Object.freeze({
  stack: describe("stack", schemas.stack), row: describe("row", schemas.row), text: describe("text", schemas.text),
  action: describe("action", schemas.action), field: describe("field", schemas.field), list: describe("list", schemas.list),
  section: describe<Props["section"]>("section", schemas.section, section) as ComponentDescription,
  card: describe<Props["card"]>("card", schemas.card, card) as ComponentDescription,
  form: describe<Props["form"]>("form", schemas.form, form) as ComponentDescription,
  tabs: describe<Props["tabs"]>("tabs", schemas.tabs, tabs) as ComponentDescription,
  table: describe<Props["table"]>("table", schemas.table, table) as ComponentDescription,
  image: describe<Props["image"]>("image", schemas.image, image) as ComponentDescription,
  status: describe<Props["status"]>("status", schemas.status, status) as ComponentDescription,
})

export function defineComponent<S extends TSchema>(name: string, props: S): ComponentDescription<Static<S>> {
  return Object.freeze({ kind: name, props })
}
