// How a composite kind looks where the application has no implementation for it.
import type { Node } from "./components.ts"
import type { CardProps, FormProps, ImageProps, SectionProps, StatusProps, TableProps, TabsProps } from "./properties.ts"

type Content = { readonly children?: readonly Node[] }
type Row = TableProps["rows"][number]

const text = (value: string, props: object = {}): Node => ({ kind: "text", props: { ...props, children: value } })
const optional = (value: string | undefined, props?: object): Node[] => (value ? [text(value, props)] : [])
const action = (label: string, onPress: () => void, props: object = {}): Node =>
  ({ kind: "action", props: { ...props, label, onPress } })
const stack = (children: Node[]): Node => ({ kind: "stack", props: {}, children })
const title = (value: string): Node[] => optional(value, { weight: "strong" })

export const section = (props: SectionProps & Content): Node =>
  stack([...title(props.title), ...optional(props.hint, { color: "muted" }), ...(props.children ?? [])])

/** A card that can be pressed gets its title as the action. */
export function card(props: CardProps & Content): Node {
  const head = props.onPress && props.title ? [action(props.title, props.onPress)] : title(props.title)
  return stack([...head, ...(props.children ?? [])])
}

export const form = (props: FormProps & Content): Node => stack([
  ...(props.children ?? []),
  ...optional(props.error, { color: "danger" }),
  action(props.submitLabel, props.onSubmit, { tone: "primary", ...(props.busy !== undefined && { busy: props.busy }) }),
])

export const tabs = (props: TabsProps & Content): Node => stack([
  {
    kind: "row", props: { wrap: true },
    children: props.items.map((item) => action(item.label, () => props.onChange(item.id),
      { tone: item.id === props.value ? "primary" : "neutral" })),
  },
  ...(props.children ?? []),
])

/** A group of labelled cells for each row. Sorting stays with the application's own table. */
export function table(props: TableProps): Node {
  const group = (row: Row): Node => {
    const cells = new Map(Object.entries(row.cells))
    const lines = props.columns.flatMap((column) => {
      const cell = cells.get(column.id)
      return cell === undefined ? [] : [`${column.label}: ${cell}`]
    })
    const [first, ...rest] = lines
    const press = props.onRowPress
    const head = first === undefined ? [] : [press ? action(first, () => press(row.id)) : text(first)]
    return stack([...head, ...rest.map((cell) => text(cell))])
  }
  const { label, empty, onMore } = props
  return {
    kind: "list",
    props: { label, ...(empty !== undefined && { empty }), ...(onMore && { onMore }) },
    children: props.rows.map(group),
  }
}

export const image = (props: ImageProps): Node => text(props.label)

export function status(props: StatusProps): Node {
  const progress = props.progress === undefined ? "" : ` ${Math.round(props.progress * 100)}%`
  return text(`${props.label}${progress}`, props.tone === "danger" ? { color: "danger" } : {})
}
