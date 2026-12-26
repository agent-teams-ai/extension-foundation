import { definePoint, defineItem, tab, type Ctx } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"

const place = definePoint("a/b/tabs", { kind: tab, input: Type.Object({ projectId: Type.String() }) })
const item = defineItem(place, "a/b/overview", { allow: ["replace"] })
type Shown = Ctx<{ place: typeof place }>
const component = async () => ({ default: (_props: { ctx: Shown }) => null })
const mounted = async () => ({ mount: (_element: HTMLElement, _ctx: Shown) => {} })
const other = async () => ({ default: (_props: { ctx: { readonly input: { readonly notebookId: string } } }) => null })

place.add("one", { title: "x", view: component })
place.add("styled", { title: "x", view: { load: component, styles: "own" } })
place.add("several", { title: "x", view: [{ load: component, styles: "frame" }, mounted] })
place.add("mapped", { title: "x", input: { notebookId: "projectId" }, view: [other] })
item.replace("replaced", { view: [component, mounted] })
item.replace("own", { view: { load: mounted, styles: "own" } })

// @ts-expect-error unknown styles
place.add("x", { title: "x", view: { load: component, styles: "mine" } })
// @ts-expect-error at least one view
place.add("x", { title: "x", view: [] })
// @ts-expect-error every view of the list takes the input of the place
place.add("x", { title: "x", view: [component, other] })
// @ts-expect-error a replacement takes the same kind of view
item.replace("x", { view: other })
