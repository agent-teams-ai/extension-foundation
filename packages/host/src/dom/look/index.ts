import { CallError } from "@extension-foundation/core/run"
import type { DrawnComponent, ThemeSource } from "@extension-foundation/core/ui"
import type { ImageLease } from "../contracts.ts"
import { action } from "./action.ts"
import { card, form, list, section } from "./containers.ts"
import { field } from "./field.ts"
import { image } from "./image.ts"
import { box, text } from "./layout.ts"
import { status } from "./status.ts"
import { table } from "./table.ts"
import { tabs } from "./tabs.ts"
export { layoutCss as simpleLookCss } from "./layout-css.ts"

/** The caller supplies the same borrowed theme used by this view's UI context. */
export function createSimpleLook(theme: ThemeSource, resolveImage?: (source: string) => ImageLease | undefined): (kind: string) => DrawnComponent {
  return kind => {
    switch (kind) {
      case "stack": case "row": return box(kind, theme)
      case "text": return text(theme)
      case "action": return action(theme)
      case "field": return field(theme)
      case "list": return list(theme)
      case "section": return section(theme)
      case "card": return card(theme)
      case "form": return form(theme)
      case "tabs": return tabs(theme)
      case "table": return table(theme)
      case "image": return image(theme, resolveImage)
      case "status": return status(theme)
      default: throw new CallError("unavailable", "never")
    }
  }
}
