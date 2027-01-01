import type { ManifestView } from "@extension-foundation/core"

export interface ViewChoice {
  readonly index: number
  readonly view: ManifestView
  readonly styles: "shared" | "own"
}

/** Choose from an already validated manifest without loading any view code or files. */
export function chooseView(
  views: readonly ManifestView[],
  options: { readonly special: readonly string[]; readonly allowStyles: readonly ("shared" | "own")[]; readonly scope: boolean },
): ViewChoice | undefined {
  const special = new Set(options.special)
  for (const [index, view] of views.entries()) {
    if (view.styles === "frame" || !view.web || view.components?.some((name) => !special.has(name)) === true) {continue}
    const styles = view.styles === "shared" && options.scope && options.allowStyles.includes("shared") ? "shared" : "own"
    if (options.allowStyles.includes(styles)) {return { index, view, styles }}
  }
  return undefined
}
