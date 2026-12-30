import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { attemptView } from "./attempt.ts"
import { chooseView } from "./choose-view.ts"
import type { FailureReason, Mounted, MountOptions } from "./index.ts"

/** One current attempt; every replacement first invalidates the preceding attempt. */
export function mountView(options: MountOptions): Mounted {
  let closed = false
  let serial = 0
  let cleanup: (() => void) | undefined
  let inputText = canonicalJson(options.input)
  let input = JSON.parse(inputText) as Json
  const fixture = options.page.fixture
  const [, digest] = /^sha256:([0-9a-f]{64})$/u.exec(options.item.digest) ?? []
  const prefix = digest === undefined ? undefined : `p${digest}`
  const next = (start: number, failure?: FailureReason): void => {
    if (closed) {return}
    const generation = ++serial
    cleanup?.(); cleanup = undefined
    if (fixture === undefined || prefix === undefined) { options.failed(failure ?? "no-view"); return }
    const scope = options.element.ownerDocument.defaultView
    let allowed: readonly ("shared" | "own")[]
    try { allowed = options.page.allowStyles?.(options.item) ?? ["shared", "own"] }
    catch (error) { options.page.reportError(error); options.failed("error"); return }
    let cursor = start
    while (cursor < options.item.views.length) {
      const choice = chooseView(options.item.views.slice(cursor), {
        special: options.page.special ?? [], allowStyles: allowed, scope: scope !== null && "CSSScopeRule" in scope,
      })
      if (choice === undefined) {break}
      const index = cursor + choice.index
      cursor = index + 1
      let permitted: boolean
      try { permitted = fixture.allows(options.item, index) }
      catch (error) { options.page.reportError(error); options.failed("error"); return }
      if (!permitted) {continue}
      let pending: FailureReason | undefined
      let ready = false
      const stop = attemptView({ ...options, input, index, way: choice.styles, prefix: `${prefix}v${index}`, failedAttempt: (reason) => {
        if (closed || serial !== generation) {return}
        if (!ready) { pending = reason; return }
        next(index + 1, reason)
      } })
      ready = true
      if (pending !== undefined) { stop(); next(index + 1, pending) }
      else {cleanup = stop}
      return
    }
    options.failed(failure ?? "no-view")
  }
  next(0)
  return {
    update: (value) => {
      if (closed) {return}
      const text = canonicalJson(value)
      if (text === inputText) {return}
      inputText = text; input = JSON.parse(text) as Json
      next(0)
    },
    close: () => { if (!closed) { closed = true; serial += 1; cleanup?.(); cleanup = undefined } },
  }
}
