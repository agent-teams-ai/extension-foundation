import type { DrawnComponent, ImageProps, ThemeSource } from "@extension-foundation/core/ui"
import type { ImageLease } from "../contracts.ts"
import { set, withTheme } from "./layout.ts"

/** Only the page owner may authorize a source; absence keeps the accessible alternative. */
export function image(theme: ThemeSource, resolve?: (source: string) => ImageLease | undefined): DrawnComponent {
  const element = document.createElement("span")
  element.className = "plugin-look plugin-look-image"
  const fallback = document.createElement("span")
  fallback.setAttribute("role", "img")
  element.append(fallback)
  let source: string | undefined, lease: ImageLease | undefined, picture: HTMLImageElement | undefined
  let onError: (() => void) | undefined
  const release = (): void => {
    const previous = lease, old = picture
    lease = undefined; picture = undefined; fallback.hidden = false
    if (old !== undefined) {
      if (onError !== undefined) {old.removeEventListener("error", onError)}
      old.removeAttribute("src"); old.remove()
    }
    onError = undefined
    previous?.close()
  }
  const showSource = (props: ImageProps): void => {
    if (source === props.source) {return}
    source = undefined; release(); source = props.source
    const next = resolve?.(props.source)
    if (next === undefined) {return}
    const node = document.createElement("img")
    node.alt = props.label
    lease = next; picture = node
    onError = () => { if (lease === next && picture === node) {release()} }
    node.addEventListener("error", onError)
    try { node.src = next.url } catch (error) { release(); throw error }
    element.insertBefore(node, fallback); fallback.hidden = true
  }
  const draw = withTheme<ImageProps>(theme, element, props => {
    fallback.setAttribute("aria-label", props.label); fallback.textContent = props.label
    showSource(props)
    if (picture !== undefined) {
      picture.alt = props.label
      if (props.width === undefined) {picture.removeAttribute("width");} else {picture.setAttribute("width", String(props.width))}
      if (props.height === undefined) {picture.removeAttribute("height");} else {picture.setAttribute("height", String(props.height))}
    }
    set(element, "--plugin-look-width", props.width === undefined ? undefined : `${props.width}px`)
    set(element, "--plugin-look-height", props.height === undefined ? undefined : `${props.height}px`)
  }, document.createElement("span"))
  return { element, content: draw.content, show: props => { draw.show(props) }, close: () => {
    try { draw.close() } finally { source = undefined; release() }
  } }
}
