import { CallError } from "@extension-foundation/core/run"
import type { Json, Prepared } from "@extension-foundation/core"
import type { ViewContext } from "@extension-foundation/core/run"
import { browserTimer } from "../client/options.ts"
import type { ViewAttachment } from "../client/contracts.ts"
import { componentHost } from "./components.ts"
import { windowContent } from "./window-content.ts"
import { windowOpener } from "./windows.ts"
import { splitStyles } from "./styles.ts"
import { createSimpleLook, simpleLookCss } from "./look/index.ts"
import type { FailureReason, KitMount, MountOptions, PageReservation } from "./index.ts"

const limit = 5 * 1024 * 1024
const release = (work: (() => void) | undefined, report: (error: unknown) => void): void => {
  if (work !== undefined) { try { work() } catch (error) { report(error) } }
}

interface AttemptOptions extends MountOptions {
  readonly index: number; readonly way: "shared" | "own"; readonly prefix: string
  readonly failedAttempt: (reason: FailureReason) => void
}

const noop = (): void => {}

function viewElements({ element, way, prefix }: AttemptOptions) {
  const document = element.ownerDocument
  const shell = document.createElement("div")
  shell.style.display = "contents"
  shell.setAttribute("data-plugin-view", prefix)
  const root = way === "own" ? shell.attachShadow({ mode: "open" }) : document
  const target: HTMLElement | ShadowRoot = way === "own" ? root as ShadowRoot : shell
  const overlay = document.createElement("div")
  overlay.setAttribute("data-plugin-view", prefix)
  const mountPoint = document.createElement("div")
  mountPoint.style.display = "contents"
  const styleTarget = way === "own" ? document.createElement("div") : document.head
  if (way === "own") { styleTarget.style.display = "none"; target.append(styleTarget) }
  target.append(mountPoint, overlay)
  element.append(shell)
  return { document, shell, root, overlay, mountPoint, styleTarget }
}

function imageResolver(options: AttemptOptions, document: Document, trusted: () => boolean, report: (error: unknown) => void) {
  const { page, item, index } = options
  return (source: string) => {
    if (!trusted() || page.image === undefined) {return}
    try {
      const lease = page.image(item, index, source)
      if (lease === undefined) {return}
      let safe = /^data:image\/(?:gif|png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(lease.url)
      if (!safe) {
        try { const url = new URL(lease.url); safe = url.protocol === "blob:" && url.origin === document.location.origin }
        catch { /* refuse non-URLs */ }
      }
      if (safe && trusted()) {return lease}
      release(lease.close, report)
    } catch (error) { report(error) }
    return
  }
}

/** Every attempted view owns an element, context and cleanup independently. */
export function attemptView(options: AttemptOptions): () => void {
  const { page, item, index, way, prefix, client, failedAttempt } = options
  const report = (error: unknown): void => { try { page.reportError(error) } catch { /* cleanup must continue */ } }
  const fixture = page.fixture
  if (fixture === undefined) { failedAttempt("no-view"); return () => {} }
  const { document, shell, root, overlay, mountPoint, styleTarget } = viewElements(options)
  const abort = new AbortController()
  const releases: (() => void)[] = []
  const styleReleases: (() => void)[] = []
  let styleReservation: PageReservation | undefined
  let styleCleanupFailed = false
  let attachment: ViewAttachment | undefined
  let dispose: (() => void) | undefined
  let closeComponents: (() => void) | undefined
  let closed = false
  let running = false
  const live = () => !closed && attachment?.ctx.signal.aborted === false
  const trusted = () => live() && fixture.allows(item, index)
  const resolveImage = imageResolver(options, document, trusted, report)
  const releaseStyle = (stop: () => void): void => {
    try { stop() } catch (error) { styleCleanupFailed = true; report(error) }
  }
  const cleanup = (): void => {
    if (closed) {return}
    closed = true; abort.abort()
    release(attachment?.close, report)
    release(dispose, report); dispose = undefined
    release(closeComponents, report); closeComponents = undefined
    for (const stop of styleReleases.toReversed()) {releaseStyle(stop)}
    if (styleReservation !== undefined) {
      const held = styleReservation
      try {
        if (styleCleanupFailed) {held.retainUntilRealmRetired()}
        else {held.release()}
      } catch (error) { report(error) }
      styleReservation = undefined
    }
    for (const stop of releases.toReversed()) {release(stop, report)}
    release(() => { shell.remove() }, report)
  }
  const fail = (reason: FailureReason): void => {
    if (closed) {return}
    cleanup(); failedAttempt(reason)
  }
  let stopClock = noop
  let timerActive = false
  const isTimerActive = (): boolean => timerActive
  const isClosed = (): boolean => closed
  const stopTimer = () => { if (timerActive) { timerActive = false; stopClock() } }
  const startTimer = () => {
    stopTimer()
    stopClock = noop
    timerActive = true
    stopClock = (page.timer ?? browserTimer).after(10_000, () => { fail("timeout") })
    if (!isTimerActive()) {stopClock()}
  }
  releases.push(stopTimer)
  try {
    startTimer()
  } catch (error) { report(error); fail("error"); return cleanup }
  if (isClosed()) {return cleanup}
  try {
    const windows = windowOpener({ document, owner: item.plugin, container: options.element, live,
      ...(page.trusted === undefined ? {} : { trusted: page.trusted }),
      ...(page.windows === undefined ? {} : { frames: page.windows }),
      draw: windowContent({ document, client, page, report }) })
    attachment = client.view(item, options.input, { root, styles: styleTarget, overlay, theme: page.theme,
      open: windows.open, place: () => { throw new CallError("unavailable", "never") },
      ...(options.content === undefined ? {} : { content: options.content }) })
    attachment.ctx.signal.addEventListener("abort", cleanup, { once: true })
    if (!trusted()) { fail("error"); return cleanup }
  } catch (error) { report(error); fail("error"); return cleanup }

  const read = async (part: "web" | "style"): Promise<{ readonly bytes: Uint8Array; readonly reservation: PageReservation }> => {
    const reservation = fixture.reserve(part, limit)
    if (reservation === undefined) {throw new CallError("limited", "later")}
    try {
      const bytes = await client.viewFile(item, index, part, abort.signal)
      if (!trusted()) {throw new CallError("unavailable", "never")}
      return { bytes, reservation }
    } catch (error) { release(() => { reservation.release() }, report); throw error }
  }
  const installStyles = (viewCss: string): void => {
    if (way === "shared" && viewCss !== "") {styleReleases.push(page.styles.use(document, `${item.digest}:${index}:${way}:view`,
      `@scope ([data-plugin-view="${prefix}"]) to ([data-plugin-border]) {\n${viewCss}\n}`))}
    if (way === "own") {
      if (page.sheet !== undefined) {styleReleases.push(page.styles.use(root, `${item.digest}:${index}:${way}:page`, page.sheet))}
      if (viewCss !== "") {styleReleases.push(page.styles.use(root, `${item.digest}:${index}:${way}:view`, viewCss))}
    }
  }
  const createView = (source: ViewContext, viewCss: string) => {
    const issued = new WeakSet<Prepared>()
    const ctx: ViewContext = Object.freeze({ ...source, prepare: (operation: { readonly op: string }, input: Json) => {
      const result = source.prepare(operation, input); issued.add(result); return result
    } })
    const components = componentHost({ document, way, prefix, sheet: page.sheet ?? "", viewCss, styles: page.styles,
      declared: item.views.at(index)?.components ?? [], special: page.special ?? [],
      key: `${item.digest}:${index}:${way}`, ...(page.create === undefined ? {} : { create: page.create }),
      ...(page.createField === undefined ? {} : { createField: page.createField }),
      look: { create: createSimpleLook(page.theme, resolveImage), css: simpleLookCss },
      live, client, issued, failed: () => { fail("error") }, componentFailed: () => { fail("component") }, report, releaseStyle })
    return { ctx, components }
  }
  const launch = async (): Promise<void> => {
    let viewCss = ""
    if (item.views.at(index)?.style !== undefined) {
      const style = await read("style")
      if (!live()) { release(() => { style.reservation.release() }, report); return }
      styleReservation = style.reservation
      const text = new TextDecoder("utf-8", { fatal: true }).decode(style.bytes)
      const parts = splitStyles(text)
      viewCss = parts.view
      if (parts.document !== "") {styleReleases.push(page.styles.use(document, `${item.digest}:${index}:${way}:document`, parts.document))}
    }
    if (!trusted()) { fail("error"); return }
    installStyles(viewCss)
    let mount: KitMount
    if (fixture.loadFile === undefined) {
      const module = await read("web")
      if (!trusted()) { release(() => { module.reservation.release() }, report); fail("error"); return }
      try { module.reservation.retainUntilRealmRetired() }
      catch (error) { release(() => { module.reservation.release() }, report); throw error }
      mount = await fixture.load(module.bytes)
    } else {
      const reservation = fixture.reserve("web", limit)
      if (reservation === undefined) {throw new CallError("limited", "later")}
      if (!trusted()) { release(() => { reservation.release() }, report); fail("error"); return }
      try { reservation.retainUntilRealmRetired() }
      catch (error) { release(() => { reservation.release() }, report); throw error }
      if (!trusted()) { fail("error"); return }
      mount = await fixture.loadFile(item, index, "web", abort.signal)
    }
    if (!trusted()) { fail("error"); return }
    const { ctx, components } = createView(attachment.ctx, viewCss)
    closeComponents = components.close
    startTimer()
    if (!trusted()) { fail("error"); return }
    const mounted = await mount(mountPoint, ctx, components.host)
    if (typeof mounted === "function") {
      if (closed) {release(mounted, report)}
      else {dispose = mounted}
    }
    if (!trusted()) { fail("error"); return }
    components.refresh()
    running = true; stopTimer()
    try { options.drawn?.() } catch (error) { report(error) }
  }
  void launch().catch((error: unknown) => { report(error); if (!closed) {fail(running ? "component" : "error")} })
  return cleanup
}
