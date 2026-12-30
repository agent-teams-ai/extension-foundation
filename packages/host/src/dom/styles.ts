/** Active stylesheet custody shared by the application's page owner. */
export interface StyleOwner {
  readonly use: (root: Document | ShadowRoot, key: string, css: string) => () => void
}
interface Entry { readonly css: string; readonly release: () => void; count: number }
const isDocument = (root: Document | ShadowRoot): root is Document => root.nodeType === 9

export function createStyleOwner(): StyleOwner {
  const roots = new WeakMap<Document | ShadowRoot, Map<string, Entry>>()
  return { use: (root, key, css) => {
    const entries = roots.get(root) ?? new Map<string, Entry>()
    if (!roots.has(root)) {roots.set(root, entries)}
    let entry = entries.get(key)
    if (entry === undefined) {
      if (isDocument(root)) {
        const style = root.createElement("style")
        style.textContent = css
        root.head.append(style)
        entry = { css, count: 0, release: () => { style.remove() } }
      } else {
        const Sheet = root.ownerDocument.defaultView?.CSSStyleSheet
        if (Sheet === undefined) {throw new Error("stylesheet-unavailable")}
        const sheet = new Sheet()
        sheet.replaceSync(css)
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
        entry = { css, count: 0, release: () => { root.adoptedStyleSheets = root.adoptedStyleSheets.filter((value) => value !== sheet) } }
      }
      entries.set(key, entry)
    } else if (entry.css !== css) {throw new Error("stylesheet-identity-mismatch")}
    entry.count += 1
    const held = entry
    let active = true
    return () => {
      if (!active) {return}
      if (held.count === 1) { held.release(); entries.delete(key) }
      held.count -= 1
      active = false
    }
  } }
}

/** Kit omits markers when the entire file belongs to the view. */
export function splitStyles(css: string): { readonly document: string; readonly view: string } {
  const marker = "/* view */"
  if (!css.startsWith("/* document */")) {return { document: "", view: css }}
  const at = css.indexOf(marker)
  if (at < 0) {throw new Error("invalid-style-file")}
  return { document: css.slice("/* document */".length, at), view: css.slice(at + marker.length) }
}
