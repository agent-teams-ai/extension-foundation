import type { DrawnComponent, TabsProps, ThemeSource } from "@extension-foundation/core/ui"
import { withTheme } from "./layout.ts"

interface Tab {
  readonly element: HTMLButtonElement
  readonly click: () => void
  readonly key: (event: KeyboardEvent) => void
}

const remove = (entry: Tab): void => {
  entry.element.removeEventListener("click", entry.click); entry.element.removeEventListener("keydown", entry.key)
  entry.element.remove()
}

export function tabs(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("div")
  element.className = "plugin-look plugin-look-tabs"
  const list = document.createElement("div"), content = document.createElement("div")
  list.setAttribute("role", "tablist"); list.setAttribute("aria-label", "Tabs")
  content.setAttribute("role", "tabpanel")
  element.append(list, content)
  const entries = new Map<string, Tab>()
  let ids: readonly string[] = [], change: ((id: string) => void) | undefined
  const create = (id: string): Tab => {
    const button = document.createElement("button")
    button.type = "button"; button.setAttribute("role", "tab")
    const click = () => { change?.(id) }
    const key = (event: KeyboardEvent) => {
      const position = ids.indexOf(id)
      if (position < 0 || ids.length === 0) {return}
      let next = position
      if (event.key === "Home") {next = 0}
      else if (event.key === "End") {next = ids.length - 1}
      else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const forward = (event.key === "ArrowRight") !== (theme.read().direction === "rtl")
        next = (position + (forward ? 1 : -1) + ids.length) % ids.length
      } else {return}
      const target = ids.at(next)
      if (target === undefined) {return}
      event.preventDefault(); entries.get(target)?.element.focus(); change?.(target)
    }
    button.addEventListener("click", click); button.addEventListener("keydown", key)
    return { element: button, click, key }
  }
  const draw = withTheme<TabsProps>(theme, element, props => {
    change = props.onChange; ids = props.items.map(item => item.id)
    for (const [id, entry] of entries) {if (!ids.includes(id)) { remove(entry); entries.delete(id) }}
    props.items.forEach((item, index) => {
      let entry = entries.get(item.id)
      if (entry === undefined) { entry = create(item.id); entries.set(item.id, entry) }
      entry.element.textContent = item.label
      entry.element.setAttribute("aria-selected", item.id === props.value ? "true" : "false")
      entry.element.tabIndex = item.id === props.value ? 0 : -1
      if (list.children.item(index) !== entry.element) {list.insertBefore(entry.element, list.children.item(index))}
    })
    content.setAttribute("aria-label", props.items.find(item => item.id === props.value)?.label ?? "Tab content")
  }, content)
  return { element, content, show: props => { draw.show(props) }, close: () => {
    draw.close(); change = undefined; ids = []
    for (const entry of entries.values()) {remove(entry)}
    entries.clear()
  } }
}
