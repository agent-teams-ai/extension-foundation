import type { CreateComponent } from "../contracts.ts"
import type { DrawnComponent } from "@extension-foundation/core/ui"
import { basic, type Problem } from "./inspect.ts"
import { fixture, kinds, sample } from "./fixtures.ts"
import { flags } from "./flags.ts"
import { keyboard, lateField } from "./keyboard.ts"
import { reopen } from "./reopen.ts"

/** Runs in a real page with caller-supplied trusted keyboard input.
 * DOM checks report observable failures, not a complete browser accessibility-tree audit.
 */
export async function checkBlocks(create: CreateComponent, press: (key: string) => Promise<void>): Promise<readonly Problem[]> {
  const problems: Problem[] = []
  for (const kind of kinds) {
    const report = (check: string, problem: string) => { problems.push({ kind, check, problem }) }
    let component: DrawnComponent | undefined
    try { component = create(kind) }
    catch { report("draw", "Creating the component threw"); continue }
    if (component === undefined) { report("simple-look", "The application supplies no implementation"); continue }
    const root = document.createElement("div"), before = document.createElement("button")
    root.dir = "rtl"; root.style.width = "320px"; root.style.position = "fixed"; root.style.left = "-10000px"
    before.type = "button"; before.textContent = "Before"
    const example = fixture(kind)
    try {
      root.append(before, component.element); document.body.append(root)
      if (example.content) {
        const content = component.content instanceof Document ? component.content.body : component.content
        content.append(document.createTextNode(sample))
      }
      component.show(example.props)
      basic(component, kind, report)
      await keyboard({ component, kind, before, press, calls: example.calls, report })
      if (kind === "field") {await lateField(component, press, report)}
      flags(component, kind, report)
      reopen(component, kind, example.props, report)
      if (!component.element.isConnected) {report("reopen", "show after close did not draw the component")}
      await keyboard({ component, kind, before, press, calls: example.calls, report: (_check, problem) => { report("reopen", problem) } })
    } catch { report("execution", "Drawing or exercising the component threw") }
    finally {
      try { component.close() } catch { report("close", "Component cleanup threw") }
      root.remove()
    }
  }
  return problems
}
export type { Problem } from "./inspect.ts"
export type * from "../index.ts"

export { mountDataOnlyChild } from "./data-only-child.ts"
