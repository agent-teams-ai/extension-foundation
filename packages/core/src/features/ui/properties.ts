// The schemas are the single source of the data properties. Functions are not data and are typed beside them.
import { Type, type Static, type TProperties } from "typebox"
import type { Prepared } from "../contract/index.ts"
import type { EditControls, EditReceipt, EditIntent } from "./typed-edit.ts"

const closed = <P extends TProperties>(properties: P) => Type.Object(properties, { additionalProperties: false })

/** What both CSS and React Native accept. */
export type OwnColor = `#${string}` | `rgb(${string})` | `rgba(${string})` | `hsl(${string})` | `hsla(${string})`
const ownColor = Type.Unsafe<OwnColor>(Type.String({ pattern: "^(#|rgba?\\(|hsla?\\()" }))
const role = Type.Enum(["surface", "panel", "text", "muted", "accent", "onAccent", "border", "focus", "danger"])
const color = Type.Union([role, ownColor, closed({ light: ownColor, dark: ownColor })])
const space = Type.Union([Type.Enum(["none", "small", "medium", "large"]), Type.Number()])
const size = Type.Enum(["small", "medium", "large"])
const textAlign = Type.Enum(["start", "center", "end"])
/** The names say the meaning, not the picture. An unknown name is drawn as no icon. */
const icon = Type.Enum([
  "add", "close", "delete", "edit", "refresh", "search", "settings", "check", "warning", "info", "more", "open",
  "download", "upload", "copy",
])

const label = Type.String()
const optionalText = Type.Optional(Type.String())
const flag = Type.Optional(Type.Boolean())
const optionalNumber = Type.Optional(Type.Number())

export const boxSchema = closed({
  gap: Type.Optional(space), padding: Type.Optional(space), radius: Type.Optional(space),
  align: Type.Optional(Type.Enum(["start", "center", "end", "stretch"])),
  justify: Type.Optional(Type.Enum(["start", "center", "end", "between"])),
  grow: flag, wrap: flag, background: Type.Optional(color), border: Type.Optional(color),
  minWidth: optionalNumber, maxWidth: optionalNumber,
})
export const textSchema = closed({
  size: Type.Optional(size), weight: Type.Optional(Type.Enum(["normal", "strong"])), color: Type.Optional(color),
  align: Type.Optional(textAlign), lines: Type.Optional(Type.Integer({ minimum: 1 })),
})
export const actionSchema = closed({
  label, icon: Type.Optional(icon), iconOnly: flag, busy: flag, disabled: flag, size: Type.Optional(size),
  tone: Type.Optional(Type.Enum(["neutral", "primary", "danger"])),
  look: Type.Optional(closed({
    background: Type.Optional(color), color: Type.Optional(color), border: Type.Optional(color), radius: Type.Optional(space),
  })),
  run: Type.Optional(Type.Unsafe<Prepared>(closed({ prepared: Type.String() }))),
})
const fieldCommon = {
  label, hint: optionalText, error: optionalText, placeholder: optionalText, disabled: flag, readOnly: flag,
  size: Type.Optional(size),
}
const textField = closed({ ...fieldCommon, type: Type.Enum(["text", "long-text"]), value: Type.String() })
const numberField = closed({ ...fieldCommon, type: Type.Literal("number"), value: Type.Optional(Type.Number()) })
/** The value is "YYYY-MM-DD". */
const dateField = closed({ ...fieldCommon, type: Type.Literal("date"), value: Type.String() })
const switchField = closed({ ...fieldCommon, type: Type.Literal("switch"), value: Type.Boolean() })
const choiceField = closed({
  ...fieldCommon, type: Type.Literal("choice"), value: Type.String(),
  options: Type.Array(closed({ value: Type.String(), label })),
})
export const listSchema = closed({ label, empty: optionalText })
export const sectionSchema = closed({ title: Type.String(), hint: optionalText })
export const cardSchema = closed({ title: Type.String() })
export const formSchema = closed({ submitLabel: label, busy: flag, error: optionalText })
export const tabsSchema = closed({ items: Type.Array(closed({ id: Type.String(), label })), value: Type.String() })
const sortBy = closed({ column: Type.String(), direction: Type.Enum(["asc", "desc"]) })
export const tableSchema = closed({
  label, empty: optionalText, sort: Type.Optional(sortBy),
  columns: Type.Array(closed({ id: Type.String(), label, align: Type.Optional(textAlign) })),
  rows: Type.Array(closed({ id: Type.String(), cells: Type.Record(Type.String(), Type.Union([Type.String(), Type.Number()])) })),
})
export const imageSchema = closed({ source: Type.String(), label, width: optionalNumber, height: optionalNumber })
export const statusSchema = closed({
  label, tone: Type.Optional(Type.Enum(["neutral", "success", "warning", "danger"])),
  progress: Type.Optional(Type.Number({ minimum: 0, maximum: 1 })),
})

export const fieldSchema = Type.Union([textField, numberField, dateField, switchField, choiceField])

/** The schema of each kind, for the descriptions of the components. */
export const schemas = {
  stack: boxSchema, row: boxSchema, text: textSchema, action: actionSchema, field: fieldSchema, list: listSchema,
  section: sectionSchema, card: cardSchema, form: formSchema, tabs: tabsSchema, table: tableSchema, image: imageSchema,
  status: statusSchema,
}

/** The data properties of each kind, without functions. A field is a union by `type`. */
export type ComponentData = {
  stack: Static<typeof boxSchema>; row: Static<typeof boxSchema>; text: Static<typeof textSchema>
  action: Static<typeof actionSchema>; field: Static<typeof fieldSchema>; list: Static<typeof listSchema>
  section: Static<typeof sectionSchema>; card: Static<typeof cardSchema>; form: Static<typeof formSchema>
  tabs: Static<typeof tabsSchema>; table: Static<typeof tableSchema>; image: Static<typeof imageSchema>
  status: Static<typeof statusSchema>
}
export type Color = NonNullable<ComponentData["stack"]["background"]>
export type Space = NonNullable<ComponentData["stack"]["gap"]>
export type Size = NonNullable<ComponentData["text"]["size"]>
export type Icon = NonNullable<ComponentData["action"]["icon"]>
export type TableSort = NonNullable<ComponentData["table"]["sort"]>

export type StackProps = ComponentData["stack"]
export type TextProps = ComponentData["text"]
export type ActionProps = Omit<ComponentData["action"], "run"> &
  ({ onPress: () => void; run?: never } | { run: Prepared; onPress?: never })
/** A value that the user changes, or one that is only read. */
export type Editable<S, V> = Omit<S, "readOnly"> &
  ({ onChange: (value: V) => void; readOnly?: false } | { readOnly: true; onChange?: never })
export type ImmediateFieldProps = { readonly mode?: never } & (
  | Editable<Extract<ComponentData["field"], { type: "text" | "long-text" }>, string>
  | Editable<Omit<Extract<ComponentData["field"], { type: "number" }>, "value"> & { value: number | undefined }, number | undefined>
  | Editable<Extract<ComponentData["field"], { type: "date" }>, string>
  | Editable<Extract<ComponentData["field"], { type: "switch" }>, boolean>
  | Editable<Extract<ComponentData["field"], { type: "choice" }>, string>)
/** The owner publishes confirmed state with the receipt supplied for that edit. */
export type DelayedTextFieldProps = Omit<Extract<ComponentData["field"], { type: "text" | "long-text" }>, "readOnly"> & {
  readonly mode: "delayed"
  readonly intent?: EditIntent
  readonly onReady: (controls: EditControls) => void
  readonly onChange: (value: string, receipt: EditReceipt) => void
  readonly readOnly?: false
}
export type FieldProps = ImmediateFieldProps | DelayedTextFieldProps
export type ListProps = ComponentData["list"] & { onMore?: () => void }
export type SectionProps = ComponentData["section"]
export type CardProps = ComponentData["card"] & { onPress?: () => void }
export type FormProps = ComponentData["form"] & { onSubmit: () => void }
export type TabsProps = ComponentData["tabs"] & { onChange: (id: string) => void }
export type TableProps = ComponentData["table"] & {
  onSort?: (sort: TableSort) => void
  onRowPress?: (id: string) => void
  onMore?: () => void
}
export type ImageProps = ComponentData["image"]
export type StatusProps = ComponentData["status"]

/** All properties of each kind, functions included, content excluded. */
export interface Props {
  stack: StackProps; row: StackProps; text: TextProps; action: ActionProps; field: ImmediateFieldProps; list: ListProps
  section: SectionProps; card: CardProps; form: FormProps; tabs: TabsProps; table: TableProps; image: ImageProps
  status: StatusProps
}
