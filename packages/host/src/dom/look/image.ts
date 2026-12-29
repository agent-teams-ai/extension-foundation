import type { DrawnComponent, ImageProps, ThemeSource } from "@extension-foundation/core/ui"
import { set, withTheme } from "./layout.ts"

/** Until a source is authorized, expose the image's text without fetching it. */
export function image(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("span")
  element.className = "plugin-look plugin-look-image"
  element.setAttribute("role", "img")
  return withTheme<ImageProps>(theme, element, props => {
    element.setAttribute("aria-label", props.label)
    element.textContent = props.label
    set(element, "--plugin-look-width", props.width === undefined ? undefined : `${props.width}px`)
    set(element, "--plugin-look-height", props.height === undefined ? undefined : `${props.height}px`)
  }, document.createElement("span"))
}
