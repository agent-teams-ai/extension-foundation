import { CallError } from "@extension-foundation/core/run"
import type { DrawnComponent, TableProps, ThemeSource } from "@extension-foundation/core/ui"
import { withTheme } from "./layout.ts"

type CellData = string | number
interface RowData { readonly id: string; readonly cells: ReadonlyMap<string, CellData> }

/** Accept current-realm plain own enumerable data without reading accessors.
 * Reflective operations on a Proxy may execute traps; this is not an isolation boundary. */
function ownData(value: unknown, array: boolean): Map<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value) !== array) {throw new Error("shape")}
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== Object.getPrototypeOf(array ? [] : {}) && (array || prototype !== null)) {throw new Error("prototype")}
  if (Object.getOwnPropertySymbols(value).length !== 0) {throw new Error("symbols")}
  const result = new Map<string, unknown>()
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (array && key === "length") {
      if (!("value" in descriptor)) {throw new Error("length")}
      const length: unknown = descriptor.value
      result.set(key, length); continue
    }
    if (descriptor.enumerable !== true || !("value" in descriptor)) {throw new Error("property")}
    const entry: unknown = descriptor.value
    result.set(key, entry)
  }
  return result
}

function rowsOf(props: TableProps): readonly RowData[] {
  try {
    const property = Object.getOwnPropertyDescriptor(props, "rows")
    if (property?.enumerable !== true || !("value" in property)) {throw new Error("rows")}
    const descriptors = ownData(property.value, true)
    const length = descriptors.get("length")
    if (typeof length !== "number" || !Number.isSafeInteger(length) || length < 0 || descriptors.size !== length + 1) {throw new Error("length")}
    const rows: RowData[] = []
    for (let index = 0; index < length; index += 1) {
      const row = ownData(descriptors.get(String(index)), false)
      const id = row.get("id")
      if (row.size !== 2 || typeof id !== "string" || !row.has("cells")) {throw new Error("row")}
      const cells = new Map<string, CellData>()
      for (const [key, value] of ownData(row.get("cells"), false)) {
        if (typeof value !== "string" && !(typeof value === "number" && Number.isFinite(value))) {throw new Error("cell")}
        cells.set(key, value)
      }
      rows.push({ id, cells })
    }
    return rows
  } catch { throw new CallError("unavailable", "never", { reason: "table-cells" }) }
}

interface Header { readonly element: HTMLTableCellElement; readonly text: HTMLSpanElement; readonly button: HTMLButtonElement; readonly click: () => void }
interface Cell { readonly element: HTMLTableCellElement; readonly text: HTMLSpanElement; readonly button: HTMLButtonElement; readonly click: () => void }
interface Row { readonly element: HTMLTableRowElement; readonly cells: Map<string, Cell> }
interface State {
  readonly head: HTMLTableRowElement; readonly body: HTMLTableSectionElement
  readonly headers: Map<string, Header>; readonly rows: Map<string, Row>
  current: TableProps | undefined
}

function header(state: State, id: string): Header {
  const element = document.createElement("th"), text = document.createElement("span"), button = document.createElement("button")
  element.scope = "col"; button.type = "button"; element.append(text, button)
  const click = () => {
    const props = state.current
    if (props?.onSort === undefined) {return}
    const direction = props.sort?.column === id && props.sort.direction === "asc" ? "desc" : "asc"
    props.onSort({ column: id, direction })
  }
  button.addEventListener("click", click)
  return { element, text, button, click }
}
function cell(state: State, row: string): Cell {
  const element = document.createElement("td"), text = document.createElement("span"), button = document.createElement("button")
  button.type = "button"; element.append(text, button)
  const click = () => { state.current?.onRowPress?.(row) }
  button.addEventListener("click", click)
  return { element, text, button, click }
}
function removeCell(value: Cell): void { value.button.removeEventListener("click", value.click); value.element.remove() }
function removeRow(value: Row): void { for (const item of value.cells.values()) {removeCell(item);} value.element.remove() }

function paintHeaders(state: State, props: TableProps): void {
  const ids = props.columns.map(column => column.id)
  for (const [id, item] of state.headers) {if (!ids.includes(id)) {
    item.button.removeEventListener("click", item.click); item.element.remove(); state.headers.delete(id)
  }}
  props.columns.forEach((column, index) => {
    let item = state.headers.get(column.id)
    if (item === undefined) { item = header(state, column.id); state.headers.set(column.id, item) }
    item.text.textContent = column.label; item.button.textContent = column.label
    item.text.hidden = props.onSort !== undefined; item.button.hidden = props.onSort === undefined
    if (props.sort?.column === column.id) {item.element.setAttribute("aria-sort", props.sort.direction === "asc" ? "ascending" : "descending")}
    else {item.element.removeAttribute("aria-sort")}
    if (column.align === undefined) {item.element.removeAttribute("data-align");} else {item.element.setAttribute("data-align", column.align)}
    if (state.head.children.item(index) !== item.element) {state.head.insertBefore(item.element, state.head.children.item(index))}
  })
}
function paintRow(state: State, props: TableProps, row: RowData, item: Row): void {
  const ids = props.columns.map(column => column.id)
  for (const [id, value] of item.cells) {if (!ids.includes(id)) { removeCell(value); item.cells.delete(id) }}
  props.columns.forEach((column, index) => {
    let value = item.cells.get(column.id)
    if (value === undefined) { value = cell(state, row.id); item.cells.set(column.id, value) }
    const content = row.cells.get(column.id)
    const label = content === undefined ? "" : String(content)
    value.text.textContent = label; value.button.textContent = label || row.id
    const clickable = index === 0 && props.onRowPress !== undefined
    value.text.hidden = clickable; value.button.hidden = !clickable
    if (column.align === undefined) {value.element.removeAttribute("data-align");} else {value.element.setAttribute("data-align", column.align)}
    if (item.element.children.item(index) !== value.element) {item.element.insertBefore(value.element, item.element.children.item(index))}
  })
}
function paintRows(state: State, props: TableProps, rows: readonly RowData[]): void {
  const ids = rows.map(row => row.id)
  for (const [id, row] of state.rows) {if (!ids.includes(id)) { removeRow(row); state.rows.delete(id) }}
  rows.forEach((row, index) => {
    let item = state.rows.get(row.id)
    if (item === undefined) { item = { element: document.createElement("tr"), cells: new Map() }; state.rows.set(row.id, item) }
    paintRow(state, props, row, item)
    if (state.body.children.item(index) !== item.element) {state.body.insertBefore(item.element, state.body.children.item(index))}
  })
}

export function table(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("div")
  element.className = "plugin-look plugin-look-table"
  const scroll = document.createElement("div"), grid = document.createElement("table"), caption = document.createElement("caption")
  scroll.className = "plugin-look-table-scroll"
  const head = document.createElement("thead"), headerRow = document.createElement("tr"), body = document.createElement("tbody")
  head.append(headerRow); grid.append(caption, head, body); scroll.append(grid)
  const empty = document.createElement("p"), more = document.createElement("button")
  more.type = "button"; more.textContent = "More"; element.append(scroll, empty, more)
  const state: State = { head: headerRow, body, headers: new Map(), rows: new Map(), current: undefined }
  let listening = false
  const click = () => { state.current?.onMore?.() }
  const draw = withTheme<TableProps>(theme, element, (props, _dark, cause) => {
    if (cause === "theme") {return}
    const rows = rowsOf(props)
    state.current = props; caption.textContent = props.label
    empty.textContent = props.empty ?? ""; empty.hidden = rows.length !== 0 || props.empty === undefined
    more.hidden = props.onMore === undefined
    paintHeaders(state, props); paintRows(state, props, rows)
  }, document.createElement("span"))
  return { element, content: draw.content,
    show: props => { draw.show(props); if (!listening) { more.addEventListener("click", click); listening = true } },
    close: () => {
      if (listening) {more.removeEventListener("click", click)}
      listening = false; state.current = undefined
      for (const item of state.headers.values()) { item.button.removeEventListener("click", item.click); item.element.remove() }
      for (const row of state.rows.values()) {removeRow(row)}
      state.headers.clear(); state.rows.clear(); draw.close()
    },
  }
}
