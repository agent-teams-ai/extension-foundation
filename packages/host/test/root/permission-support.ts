import assert from "node:assert/strict"
import type { Json, Manifest, NeedUse } from "@extension-foundation/core"
import type { Area, CapabilityInfo, PluginHistory, PluginStorage } from "../../src/index.ts"
import { ann, archiveOf, data, open, write } from "./host-support.ts"
import type { Data } from "./host-support.ts"

export const text = { type: "string" } as const
export const info: CapabilityInfo = {
  id: "app/notes.add",
  effect: "send",
  input: { type: "object", properties: { project: text, text }, required: ["project", "text"] },
  output: { type: "object" },
  contract: "notes-add-1",
  object: { type: "app/project", id: ["project"] },
}
export const p1 = { type: "app/project", id: ["p1"] } as const
export const caller = "acme/a/main"

export const shape = (uses: readonly NeedUse[]): Partial<Manifest> => ({
  needs: [{ id: info.id, contract: info.contract }],
  contributes: [{ id: caller, action: "handle", target: write, fields: {}, uses, file: "logic/write.js" }],
  opens: {
    places: [], items: [], events: [],
    operations: [{
      id: write, exportName: "write", output: {}, allow: [], uses: [],
      input: { type: "object", properties: { projectId: { type: "string" }, text: { type: "string" } } },
    }],
  },
  settings: [
    { name: "label", kind: "value", title: "Label", for: "everyone", schema: { type: "string" }, default: "a" },
  ],
})
export const bound = shape([{ id: info.id, on: { project: "projectId" } }])

interface Written { readonly projectId: string; readonly text: string }

export interface Fixture extends Data {
  readonly sent: Json[]
  /** Every value that was ever saved. */
  readonly saved: string[]
  /** The kinds of the records that were removed, in order. */
  readonly removed: string[]
  readonly down: { history: boolean }
}

/** `add` is what the handler passes to the capability, `capability` is what the application declares for it. */
export const fixture = (
  manifest: Partial<Manifest> = bound,
  { capability = info, add = (input: Written): Json => ({ project: input.projectId, text: input.text }) } = {},
): Fixture => {
  const base = data()
  const sent: Json[] = []
  const saved: string[] = []
  const removed: string[] = []
  const down = { history: false }
  const storage: PluginStorage = {
    ...base.storage,
    save: async (record) => {
      saved.push(JSON.stringify(record.value))
      return base.storage.save(record)
    },
    remove: async (kind, key, expected) => {
      removed.push(kind)
      return base.storage.remove(kind, key, expected)
    },
  }
  const history: PluginHistory = {
    ...base.history,
    append: async (line) => {
      if (down.history) {
        throw new Error("history is down")
      }
      return base.history.append(line)
    },
  }
  base.archives.set("acme/a", archiveOf("acme/a", manifest))
  const run = async (input: Written, ctx: {
    readonly notes: { readonly add: (given: Json) => Promise<Json> }
  }) => {
    await ctx.notes.add(add(input))
    return {}
  }
  const files = { ...base.files, load: async () => ({ run }) }
  const capabilities = {
    list: () => [capability],
    run: async (_id: string, input: Json) => {
      sent.push(input)
      return {}
    },
  }
  return { ...base, storage, history, files, capabilities, sent, saved, removed, down }
}

export const opened = async (given: Fixture) => {
  const host = await open(given)
  return { host, area: await host.area("notes") }
}
export const installed = async (area: Area, choice: "fresh" | "reuse" = "fresh") => area.install((await area.preview("mem:acme/a", ann)).preview, ann, choice)
export const post = (area: Area, projectId = "p1", text = "hello") => area.call(write, { projectId, text }, ann)
export const only = async (area: Area) => {
  const { items } = await area.questions(ann)
  assert.equal(items.length, 1)
  return items[0]!
}
