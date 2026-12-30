import { CallError } from "@extension-foundation/core/run"
import type { ActionProps, DrawnComponent, Icon, ThemeSource } from "@extension-foundation/core/ui"
import { attribute, color, set, space, withTheme } from "./layout.ts"

const icons: ReadonlyMap<string, string> = new Map(Object.entries({ add: "+", close: "×", delete: "−", edit: "✎",
  refresh: "↻", search: "⌕", settings: "⚙", check: "✓", warning: "!", info: "i", more: "…", open: "↗",
  download: "↓", upload: "↑", copy: "⧉" } satisfies Record<Icon, string>))

/** W1 normalizes prepared actions against the current attachment before show. */
export function action(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("button")
  element.type = "button"
  element.className = "plugin-look plugin-look-action"
  const icon = document.createElement("span")
  icon.setAttribute("aria-hidden", "true")
  const label = document.createElement("span"), waiting = document.createElement("span")
  waiting.setAttribute("aria-hidden", "true")
  element.append(icon, label, waiting)
  let press: (() => void) | undefined
  let listening = false
  const click = () => { press?.() }
  const draw = withTheme<ActionProps>(theme, element, (props, dark) => {
    press = props.onPress
    element.disabled = props.disabled === true || props.busy === true
    element.setAttribute("aria-label", props.label)
    element.setAttribute("aria-busy", props.busy === true ? "true" : "false")
    icon.textContent = props.icon === undefined ? "" : icons.get(props.icon) ?? ""
    label.textContent = props.label
    label.hidden = props.iconOnly === true
    waiting.textContent = props.busy === true ? " …" : ""
    attribute(element, "data-tone", props.tone)
    attribute(element, "data-size", props.size)
    set(element, "--plugin-look-background", color(props.look?.background, dark))
    set(element, "--plugin-look-color", color(props.look?.color, dark))
    set(element, "--plugin-look-border", color(props.look?.border, dark))
    set(element, "--plugin-look-radius", space(props.look?.radius))
  }, document.createElement("span"))
  return {
    element, content: draw.content,
    show: (value: object) => {
      const props = value as ActionProps
      if (props.onPress === undefined) {throw new CallError("unavailable", "never")}
      draw.show(props)
      if (!listening) { element.addEventListener("click", click); listening = true }
    },
    close: () => {
      if (listening) {element.removeEventListener("click", click)}
      listening = false; press = undefined; draw.close()
    },
  }
}
