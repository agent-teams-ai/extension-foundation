import type { Color, DrawnComponent, StackProps, TextProps, ThemeSource } from "@extension-foundation/core/ui"

const roles = new Set(["surface", "panel", "text", "muted", "accent", "onAccent", "border", "focus", "danger"])
const spaces: ReadonlyMap<string, string> = new Map(Object.entries({ none: "0", small: "var(--plugin-space-small, 0.25rem)",
  medium: "var(--plugin-space-medium, 0.75rem)", large: "var(--plugin-space-large, 1.5rem)" } satisfies Record<Exclude<StackProps["gap"], number | undefined>, string>))

export function set(element: HTMLElement, name: string, value: string | undefined): void {
  if (value === undefined) {element.style.removeProperty(name);} else {element.style.setProperty(name, value)}
}
export function space(value: StackProps["gap"]): string | undefined {
  return value === undefined ? undefined : typeof value === "number" ? `${value}px` : spaces.get(value)
}
export function color(value: Color | undefined, dark: boolean): string | undefined {
  if (value === undefined) {return undefined}
  if (typeof value !== "string") {return dark ? value.dark : value.light}
  return roles.has(value) ? `var(--plugin-${value}, var(--plugin-look-default-${value}))` : value
}
export function attribute(element: HTMLElement, name: string, value: string | boolean | undefined): void {
  if (value === undefined || value === false) {element.removeAttribute(name)}
  else {element.setAttribute(name, value === true ? "true" : value)}
}

/** The page owns theme; this component owns only its show-scoped subscription. */
export function withTheme<P extends object>(theme: ThemeSource, element: HTMLElement, paint: (props: P, dark: boolean, cause: "show" | "theme") => void, content: HTMLElement = element): DrawnComponent & { readonly show: (props: P) => void } {
  let current: P | undefined
  let stop: (() => void) | undefined
  const refresh = (cause: "show" | "theme") => {
    if (current === undefined) {return}
    const { dark } = theme.read()
    attribute(element, "data-plugin-look-dark", dark)
    paint(current, dark, cause)
  }
  return {
    element, content,
    show: (props: object) => {
      current = props as P
      refresh("show")
      if (stop === undefined) {stop = theme.watch(() => { refresh("theme") })}
    },
    close: () => {
      current = undefined
      const detach = stop
      stop = undefined
      detach?.()
    },
  }
}

/** Box children remain in the same element across every show. */
export function box(kind: "stack" | "row", theme: ThemeSource): DrawnComponent {
  const element = document.createElement("div")
  element.className = `plugin-look plugin-look-${kind}`
  return withTheme<StackProps>(theme, element, (props, dark) => {
    set(element, "--plugin-look-gap", space(props.gap))
    set(element, "--plugin-look-padding", space(props.padding))
    set(element, "--plugin-look-radius", space(props.radius))
    set(element, "--plugin-look-background", color(props.background, dark))
    set(element, "--plugin-look-border", color(props.border, dark))
    set(element, "--plugin-look-min-width", props.minWidth === undefined ? undefined : `${props.minWidth}px`)
    set(element, "--plugin-look-max-width", props.maxWidth === undefined ? undefined : `${props.maxWidth}px`)
    attribute(element, "data-align", props.align)
    attribute(element, "data-justify", props.justify)
    attribute(element, "data-grow", props.grow)
    attribute(element, "data-wrap", props.wrap)
    attribute(element, "data-border", props.border !== undefined)
  })
}

export function text(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("span")
  element.className = "plugin-look plugin-look-text"
  return withTheme<TextProps>(theme, element, (props, dark) => {
    set(element, "--plugin-look-color", color(props.color, dark))
    set(element, "--plugin-look-lines", props.lines === undefined ? undefined : String(props.lines))
    attribute(element, "data-size", props.size)
    attribute(element, "data-weight", props.weight)
    attribute(element, "data-align", props.align)
    attribute(element, "data-lines", props.lines !== undefined)
  })
}
