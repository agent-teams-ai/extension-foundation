import type { DrawnComponent, StatusProps, ThemeSource } from "@extension-foundation/core/ui"
import { withTheme } from "./layout.ts"

/** Status has no child content; its hidden content target remains detached. */
export function status(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("div")
  element.className = "plugin-look plugin-look-status"
  element.setAttribute("role", "status")
  const marker = document.createElement("span")
  marker.setAttribute("aria-hidden", "true")
  const label = document.createElement("span")
  const progress = document.createElement("progress")
  progress.max = 1
  element.append(marker, label, progress)
  return withTheme<StatusProps>(theme, element, props => {
    marker.textContent = props.tone === "success" ? "✓ " : props.tone === "warning" || props.tone === "danger" ? "! " : ""
    label.textContent = props.label
    element.setAttribute("data-tone", props.tone ?? "neutral")
    progress.setAttribute("aria-label", props.label)
    progress.hidden = props.progress === undefined
    if (props.progress === undefined) {progress.removeAttribute("value")}
    else {progress.value = props.progress}
  }, document.createElement("span"))
}
