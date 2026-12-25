import { Type } from "typebox"
import { commands, defineNeeds, defineOperation, defineState, type Ctx, type Host } from "../../../../src/features/contract/index.ts"
import { Action, Place } from "../../../../src/features/ui-react/index.ts"
import { entryPanels } from "../chain/history/contract.ts"
import { createIssues, meetingEnded, openTask, repository, tasks } from "../chain/meetings/contract.ts"
import { projectTabs } from "../chain/projects/contract.ts"
import { notesPage } from "../chain/universal/notes-app/contract.ts"
import { hide, refresh } from "../chain/universal/logic/contract.ts"

const key = Type.Object({ repositoryId: Type.String() })
// @ts-expect-error for object needs object
defineState("a/b/c", { key, value: Type.String(), initial: "", for: "object" })
// @ts-expect-error for object needs object, also without a key
defineState("a/b/d", { value: Type.String(), initial: "", for: "object" })
// @ts-expect-error object names a field that the key does not have
defineState("a/b/e", { key, value: Type.String(), initial: "", for: "object", object: repository.from({ id: "nope" }) })
// @ts-expect-error the ID has two parts, one is not linked
defineOperation("a/b/c", { input: Type.Object({ team: Type.String() }), output: Type.Null(), uses: [tasks.read.on({ teamId: "team" })] })
type Buttons = Ctx<{ needs: ReturnType<typeof defineNeeds<[typeof createIssues]>> }>
export function prepared(ctx: Buttons, empty: Ctx<{}>, own: Ctx<{ needs: ReturnType<typeof defineNeeds<[typeof openTask]>> }>) {
  // @ts-expect-error both onPress and run
  const both = <Action label="x" onPress={() => {}} run={ctx.prepare(createIssues, { meetingId: "1" })} />
  // @ts-expect-error run takes a prepared call, not the operation
  const raw = <Action label="x" run={createIssues} />
  // @ts-expect-error there is no input prop
  const extra = <Action label="x" run={ctx.prepare(createIssues, { meetingId: "1" })} input={{ meetingId: "1" }} />
  // @ts-expect-error prepare of an operation that is not in uses
  own.prepare(createIssues, { meetingId: "1" })
  // @ts-expect-error prepare without any need
  empty.prepare(createIssues, { meetingId: "1" })
  // @ts-expect-error wrong input of prepare
  ctx.prepare(createIssues, { id: "1" })
  return [both, raw, extra]
}
// @ts-expect-error settings are not named in the type of the file
export const noSettings = (ctx: Buttons) => ctx.settings
// @ts-expect-error a view with its own input needs a mapping: the place has another one
projectTabs.add("x", { title: "x", uses: defineNeeds(refresh, hide), view: () => import("../chain/universal/views/page.tsx") })
// @ts-expect-error the same view in the second place, also without a mapping
notesPage.add("x", { title: "x", uses: defineNeeds(refresh, hide), view: () => import("../chain/universal/views/page.tsx") })
// @ts-expect-error the mapping names a field that the place does not have
projectTabs.add("x", { title: "x", uses: defineNeeds(refresh, hide), input: { subject: "notebookId" }, view: () => import("../chain/universal/views/page.tsx") })
// @ts-expect-error the mapping fills a field that the view does not have
projectTabs.add("x", { title: "x", uses: defineNeeds(refresh, hide), input: { topic: "projectId" }, view: () => import("../chain/universal/views/page.tsx") })
export function app(host: Host) {
  // @ts-expect-error wrong data of an event
  host.emit(meetingEnded, { id: "1" }, { eventId: "e", subject: "u" })
}
// @ts-expect-error a command has no uses
commands.add("x", { title: "x", run: createIssues, uses: defineNeeds(createIssues) })
// @ts-expect-error wrong input of the shown place
export const badPlace = <Place point={entryPanels} input={{ id: "1" }} />
