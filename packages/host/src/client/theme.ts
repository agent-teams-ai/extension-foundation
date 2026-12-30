import type { FromPage, Theme, ThemeSource } from "@extension-foundation/core/ui"

/** One page owner closes this source; views borrow only its read/watch facet.
 * Defaults use system color and motion, root dir (rtl or ltr), and root lang,
 * browser language or "und". Applications can supply their own ready source.
 */
export function browserTheme(document: FromPage<"Document">, window: FromPage<"Window">): { readonly source: ThemeSource; readonly close: () => void } {
  const dark = window.matchMedia("(prefers-color-scheme: dark)")
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
  const listeners = new Set<() => void>()
  const language = (): string => {
    const root = document.documentElement.getAttribute("lang")?.trim()
    if (root !== undefined && root !== "") {return root}
    return window.navigator.language || "und"
  }
  const snapshot = (): Theme => Object.freeze({ dark: dark.matches, reducedMotion: motion.matches,
    direction: document.documentElement.getAttribute("dir")?.toLowerCase() === "rtl" ? "rtl" : "ltr",
    language: language() })
  let value = snapshot()
  let closed = false
  let pending = false
  let scheduled = false
  const deliver = () => {
    let rounds = 0
    while (pending) {
      if (closed) {break}
      pending = false
      if (++rounds > 64) { reportError(new Error("theme.delivery.cascade")); break }
      for (const listener of Array.from(listeners)) {
        if (!listeners.has(listener)) {continue}
        try { listener() } catch (error) { reportError(error) }
      }
    }
    scheduled = false
  }
  const update = () => {
    if (closed) {return}
    const next = snapshot()
    if (value.dark === next.dark && value.reducedMotion === next.reducedMotion &&
        value.direction === next.direction && value.language === next.language) {return}
    value = next
    pending = true
    if (!scheduled) { scheduled = true; queueMicrotask(deliver) }
  }
  const observer = new MutationObserver(update)
  let release: () => unknown[]
  try { release = acquire({ window, dark, motion, observer, update, root: document.documentElement }) }
  catch (error) { closed = true; throw error }
  return {
    source: Object.freeze({ read: () => { if (closed) {throw new Error("theme source is closed");} return value }, watch: (listener: () => void) => {
      if (closed) {throw new Error("theme source is closed")}
      const subscription = () => { listener() }
      listeners.add(subscription)
      return () => { listeners.delete(subscription) }
    } }),
    close: () => {
      if (closed) {return}
      closed = true
      const failures = release()
      listeners.clear()
      if (failures.length > 0) {throw new AggregateError(failures, "theme cleanup failed")}
    },
  }
}

function acquire(options: {
  readonly window: Window; readonly dark: MediaQueryList; readonly motion: MediaQueryList
  readonly observer: MutationObserver; readonly update: () => void; readonly root: HTMLElement
}): () => unknown[] {
  const { window, dark, motion, observer, update, root } = options
  const cleanups: (() => void)[] = []
  const release = (): unknown[] => {
    const failures: unknown[] = []
    for (const cleanup of cleanups.splice(0).toReversed()) {
      try { cleanup() } catch (error) { failures.push(error) }
    }
    return failures
  }
  try {
    cleanups.push(() => { observer.disconnect() })
    observer.observe(root, { attributes: true, attributeFilter: ["dir", "lang"] })
    cleanups.push(() => { dark.removeEventListener("change", update) })
    dark.addEventListener("change", update)
    cleanups.push(() => { motion.removeEventListener("change", update) })
    motion.addEventListener("change", update)
    cleanups.push(() => { window.removeEventListener("languagechange", update) })
    window.addEventListener("languagechange", update)
  } catch (error) {
    const failures = release()
    if (failures.length > 0) {throw new AggregateError([error, ...failures], "theme acquisition and cleanup failed", { cause: error })}
    throw error
  }
  return release
}
