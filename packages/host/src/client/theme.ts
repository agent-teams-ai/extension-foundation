import type { Theme, ThemeSource } from "@extension-foundation/core/ui"

/** One page owner closes this source; views borrow only its read/watch facet.
 * Defaults use system color and motion, root dir (rtl or ltr), and root lang,
 * browser language or "und". Applications can supply their own ready source.
 */
export function browserTheme(document: Document, window: Window): { readonly source: ThemeSource; readonly close: () => void } {
  const dark = window.matchMedia("(prefers-color-scheme: dark)")
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
  const listeners = new Set<() => void>()
  const snapshot = (): Theme => Object.freeze({ dark: dark.matches, reducedMotion: motion.matches,
    direction: document.documentElement.getAttribute("dir")?.toLowerCase() === "rtl" ? "rtl" : "ltr",
    language: document.documentElement.getAttribute("lang")?.trim() || window.navigator.language || "und" })
  let value = snapshot()
  let closed = false
  let pending = false
  let scheduled = false
  const deliver = () => {
    let rounds = 0
    while (pending && !closed) {
      pending = false
      if (++rounds > 64) { reportError(new Error("theme.delivery.cascade")); break }
      for (const listener of [...listeners]) {
        if (!listeners.has(listener)) continue
        try { listener() } catch (error) { reportError(error) }
      }
    }
    scheduled = false
  }
  const update = () => {
    if (closed) return
    const next = snapshot()
    if (value.dark === next.dark && value.reducedMotion === next.reducedMotion &&
        value.direction === next.direction && value.language === next.language) return
    value = next
    pending = true
    if (!scheduled) { scheduled = true; queueMicrotask(deliver) }
  }
  const observer = new MutationObserver(update)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["dir", "lang"] })
  dark.addEventListener("change", update)
  motion.addEventListener("change", update)
  return {
    source: Object.freeze({ read: () => { if (closed) throw new Error("theme source is closed"); return value }, watch: (listener: () => void) => {
      if (closed) throw new Error("theme source is closed")
      const subscription = () => listener()
      listeners.add(subscription)
      return () => { listeners.delete(subscription) }
    } }),
    close: () => {
      if (closed) return
      closed = true
      observer.disconnect()
      dark.removeEventListener("change", update)
      motion.removeEventListener("change", update)
      listeners.clear()
    },
  }
}
