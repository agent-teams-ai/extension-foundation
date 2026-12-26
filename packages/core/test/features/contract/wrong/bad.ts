import { entryPanels, historyTab } from "../chain/history/contract.ts"
import { createTask, projectTabs } from "../chain/projects/contract.ts"
import { definePlugin } from "../../../../src/features/contract/index.ts"
import type { HistoryCtx } from "../chain/history/needs.ts"
// @ts-expect-error the owner did not allow replacing this tab
historyTab.replace("x", { view: () => import("../chain/rules/panel.ts") })
// @ts-expect-error unknown field
historyTab.change("x", { titel: "Log" })
// @ts-expect-error a component for another place
projectTabs.add("x", { title: "x", view: () => import("../chain/rules/panel.ts") })
// @ts-expect-error a check may not return a result
createTask.check("x", { run: () => import("../chain/rules/local-task.ts") })
// @ts-expect-error a wrapper needs the result type of the operation
createTask.wrap("x", { run: async () => ({ run: async () => ({ id: 1 }) }) })
// @ts-expect-error only described contributions are accepted
definePlugin({ id: "a/b", contributes: [{ title: "x" }] })
export function g(ctx: import("../chain/projects/needs.ts").TaskCtx) {
  // @ts-expect-error the operation is not among the needs
  ctx.call(createTask, { projectId: "1", title: "x" })
}
export function f(el: HTMLElement, ctx: HistoryCtx) {
  // @ts-expect-error wrong input of the shown place
  ctx.ui.place(el, entryPanels, { id: "1" })
  // @ts-expect-error wrong input of an operation
  ctx.call(createTask, { projectId: "1" })
  // @ts-expect-error not declared
  ctx.issues
}

import { defineNeeds, defineOperation, type Ctx } from "../../../../src/features/contract/index.ts"
import { issues, projects } from "../chain/app.ts"
import { Type } from "typebox"
// @ts-expect-error the component needs projects.read, but uses is missing
projectTabs.add("x", { title: "x", view: () => import("../chain/history/view.tsx") })
// @ts-expect-error uses lacks createTask
projectTabs.add("x", { title: "x", uses: defineNeeds(projects.read), view: () => import("../chain/history/view.tsx") })
// @ts-expect-error an inner need with an object must say which one
defineOperation("a/b/c", { input: Type.Object({ p: Type.String() }), output: Type.Object({}), allow: [], uses: [issues.create] })
defineOperation("a/b/c", { input: Type.Object({ p: Type.String() }), output: Type.Object({}), allow: [], uses: [issues.create.on("every"), projects.list] })
// @ts-expect-error the handler uses more than the operation declares
createTask.handle("x", { run: async () => ({ run: async (i: { projectId: string; title: string }, ctx: Ctx<{ needs: ReturnType<typeof defineNeeds<[typeof projects.read]>> }>) => ({ id: (await ctx.projects.read({ id: i.projectId })).name, title: "" }) }) })
export async function h(ctx: Ctx<{ needs: typeof listNeeds }>) {
  const all = await ctx.projects.list({})
  // @ts-expect-error a list may be incomplete, this must be checked first
  all.items
  return all.complete ? all.items : all.visible
}
const listNeeds = defineNeeds(projects.list)

import { refreshed } from "../chain/history/contract.ts"
export function v(ctx: HistoryCtx, job: Ctx<{}>) {
  const now: string = ctx.state(refreshed).read()
  // @ts-expect-error a view reads and watches, only logic writes
  ctx.state(refreshed).set("x")
  // @ts-expect-error wrong value
  job.state(refreshed).set(1)
  // @ts-expect-error logic reads asynchronously
  const later: string = job.state(refreshed).read()
  return now
}

// --- step 2 additions
import { hide, loadEntries, refresh } from "../chain/universal/logic/contract.ts"
import { contact, Contact } from "../chain/contacts/contract.ts"
import { defineCapability, listed } from "../../../../src/features/contract/index.ts"
// @ts-expect-error a handle without a name
createTask.handle({ run: () => import("../chain/projects/create-task.ts") })
// @ts-expect-error uses in the handler of an operation that already declares its own
createTask.handle("x", { uses: defineNeeds(projects.read), run: () => import("../chain/projects/create-task.ts") })
// @ts-expect-error a view calls refresh, but the contribution has no uses
projectTabs.add("x", { title: "x", view: () => import("../chain/universal/views/page.tsx") })
// @ts-expect-error a view calls refresh, but uses lists only hide
projectTabs.add("x", { title: "x", uses: defineNeeds(hide), view: () => import("../chain/universal/views/page.tsx") })
export function own(ctx: Ctx<{ needs: ReturnType<typeof defineNeeds<[typeof hide]>> }>) {
  // @ts-expect-error own operation that is not in uses
  ctx.call(refresh, { subject: "1" })
}
// @ts-expect-error a request with allow handle and no object
defineOperation("a/b/request", { input: Type.Object({ s: Type.String() }), output: Type.Null(), allow: ["handle"] })
// @ts-expect-error the request has an object: an inner need must say which one
defineOperation("a/b/outer", { input: Type.Object({ s: Type.String() }), output: Type.Null(), uses: [loadEntries] })
// @ts-expect-error object of a request names a field that the input does not have
defineOperation("a/b/field", { input: Type.Object({ s: Type.String() }), output: Type.Null(), allow: ["handle"], object: "nope" })
// @ts-expect-error object of a capability names a field that the input does not have
defineCapability("a/b.object", { input: Type.Object({ id: Type.String() }), output: Contact, effect: "read", object: contact.from({ id: "nope" }) })
// @ts-expect-error returns names a field that the output does not have
defineCapability("a/b.returns", { input: Type.Object({}), output: Contact, effect: "read", returns: contact.from({ id: "nope" }) })
// @ts-expect-error returns names a revision field that the list row does not have
defineCapability("a/b.rows", { input: Type.Object({}), output: listed(Contact), effect: "read", returns: contact.from({ id: "id", revision: "nope" }) })

// --- ordinary settings next to secrets
import { setting } from "../../../../src/features/contract/index.ts"
import type { settings } from "../chain/settings.ts"
export function s(ctx: Ctx<{ settings: typeof settings }>) {
  // @ts-expect-error a secret is not a string
  const t: string = ctx.settings.token
  return t
}
// @ts-expect-error the default of a string setting must be a string
setting(Type.String(), { title: "x", default: 1 })

// --- state of another plugin is only for reading
import { defineReadableState, defineState } from "../../../../src/features/contract/index.ts"
import { entries, readerNeeds, refreshed as theirs } from "../chain/readable/contract.ts"
import { createIssues, openTask, summaryPage } from "../chain/meetings/contract.ts"
import type { needs } from "../chain/meetings/needs.ts"
import { schedule } from "../../../../src/features/contract/index.ts"
export function r(ctx: Ctx<{ needs: typeof readerNeeds }>, empty: Ctx<{}>) {
  // @ts-expect-error no set on a readable state
  ctx.state(theirs).set("x")
  // @ts-expect-error no update on a readable state
  ctx.state(theirs).update((current: string) => current)
  // @ts-expect-error the state is not in the needs
  empty.state(theirs)
  // @ts-expect-error wrong key
  ctx.state(entries, { id: "1" })
}
// @ts-expect-error the file reads a state that is missing in uses
schedule.add("x", { every: "1h", run: () => import("../chain/readable/count.ts") })
// @ts-expect-error an author does not list its own state
defineNeeds(defineState("a/b/own", { value: Type.String(), initial: "" }))
export const theirsOnly = defineReadableState("a/b/theirs", { value: Type.String(), initial: "" })

// --- an object of several fields
// @ts-expect-error every field of the object needs a target
openTask.on({ team: "team" })
// @ts-expect-error object names a field that the input does not have
defineOperation("a/b/two", { input: Type.Object({ team: Type.String() }), output: Type.Null(), allow: ["handle"], object: ["team", "nope"] })

// --- links
// @ts-expect-error the place needs its input
summaryPage.link({})
export function n(ctx: Ctx<{ needs: typeof needs }>) {
  // @ts-expect-error open is a link, not a place
  ctx.notify({ to: "me", title: "x", open: summaryPage })
}

// --- a mixed list of needs is checked item by item
// @ts-expect-error a need with an object next to one without it must still say which one
defineOperation("a/b/mixed", { input: Type.Object({ p: Type.String() }), output: Type.Null(), uses: [projects.list, issues.create] })
// @ts-expect-error `with` keeps the duty to say which object
defineOperation("a/b/with", { input: Type.Object({ p: Type.String() }), output: Type.Null(), uses: [issues.create.with({ optional: true })] })

// --- an empty result is null, not never
export async function o(ctx: Ctx<{ needs: ReturnType<typeof defineNeeds<[typeof createIssues]>> }>) {
  // @ts-expect-error the result is null
  const text: string = await ctx.call(createIssues, { meetingId: "1" })
  const nothing: null = await ctx.call(createIssues, { meetingId: "1" })
  return [text, nothing]
}
// @ts-expect-error a handler may not ask for more input than the operation gives
createTask.replace("x", { run: async () => ({ run: async (input: { projectId: string; title: string; extra: number }) => ({ id: String(input.extra), title: "" }) }) })
