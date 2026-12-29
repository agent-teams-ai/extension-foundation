import type { DrawnComponent, TableProps, ThemeSource } from "@extension-foundation/core/ui"
import { withTheme } from "./layout.ts"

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
    if (props?.onSort === undefined) return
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
function removeRow(value: Row): void { for (const item of value.cells.values()) removeCell(item); value.element.remove() }

function paintHeaders(state: State, props: TableProps): void {
  const ids = props.columns.map(column => column.id)
  for (const [id, item] of state.headers) if (!ids.includes(id)) {
    item.button.removeEventListener("click", item.click); item.element.remove(); state.headers.delete(id)
  }
  props.columns.forEach((column, index) => {
    let item = state.headers.get(column.id)
    if (item === undefined) { item = header(state, column.id); state.headers.set(column.id, item) }
    item.text.textContent = column.label; item.button.textContent = column.label
    item.text.hidden = props.onSort !== undefined; item.button.hidden = props.onSort === undefined
    if (props.sort?.column === column.id) item.element.setAttribute("aria-sort", props.sort.direction === "asc" ? "ascending" : "descending")
    else item.element.removeAttribute("aria-sort")
    if (column.align === undefined) item.element.removeAttribute("data-align"); else item.element.setAttribute("data-align", column.align)
    if (state.head.children.item(index) !== item.element) state.head.insertBefore(item.element, state.head.children.item(index))
  })
}
function paintRow(state: State, props: TableProps, row: TableProps["rows"][number], item: Row): void {
  const ids = props.columns.map(column => column.id)
  for (const [id, value] of item.cells) if (!ids.includes(id)) { removeCell(value); item.cells.delete(id) }
  props.columns.forEach((column, index) => {
    let value = item.cells.get(column.id)
    if (value === undefined) { value = cell(state, row.id); item.cells.set(column.id, value) }
    const content = row.cells[column.id]
    const label = content === undefined ? "" : String(content)
    value.text.textContent = label; value.button.textContent = label || row.id
    const clickable = index === 0 && props.onRowPress !== undefined
    value.text.hidden = clickable; value.button.hidden = !clickable
    if (column.align === undefined) value.element.removeAttribute("data-align"); else value.element.setAttribute("data-align", column.align)
    if (item.element.children.item(index) !== value.element) item.element.insertBefore(value.element, item.element.children.item(index))
  })
}
function paintRows(state: State, props: TableProps): void {
  const ids = props.rows.map(row => row.id)
  for (const [id, row] of state.rows) if (!ids.includes(id)) { removeRow(row); state.rows.delete(id) }
  props.rows.forEach((row, index) => {
    let item = state.rows.get(row.id)
    if (item === undefined) { item = { element: document.createElement("tr"), cells: new Map() }; state.rows.set(row.id, item) }
    paintRow(state, props, row, item)
    if (state.body.children.item(index) !== item.element) state.body.insertBefore(item.element, state.body.children.item(index))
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
  const draw = withTheme<TableProps>(theme, element, props => {
    state.current = props; caption.textContent = props.label
    empty.textContent = props.empty ?? ""; empty.hidden = props.rows.length !== 0 || props.empty === undefined
    more.hidden = props.onMore === undefined
    paintHeaders(state, props); paintRows(state, props)
  }, document.createElement("span"))
  return { element, content: draw.content,
    show: props => { draw.show(props); if (!listening) { more.addEventListener("click", click); listening = true } },
    close: () => {
      if (listening) more.removeEventListener("click", click)
      listening = false; state.current = undefined
      for (const item of state.headers.values()) { item.button.removeEventListener("click", item.click); item.element.remove() }
      for (const row of state.rows.values()) removeRow(row)
      state.headers.clear(); state.rows.clear(); draw.close()
    },
  }
}
