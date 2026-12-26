import assert from "node:assert/strict"
import test from "node:test"
import { capability, fixture, flowsOf, summarize } from "./support.ts"

const caps = [
  capability("acme/projects.read", { importance: "ordinary" }),
  capability("acme/issues.create", { effect: "send" }),
]
const choices = {
  revision: 1,
  picked: {
    "acme/projects/create-task": "carol/rules/local",
    "acme/projects/create-task#handle": "acme/projects/main",
  },
  order: {},
}
const chain = () => [fixture("projects"), fixture("history"), fixture("rules")]

const task = "acme/projects/create-task"

test("4: the chain of the fixtures lists every item", async () => {
  const result = await summarize(caps, chain(), choices)
  assert.deepEqual([...result], [
    ["acme/projects", [
      { kind: "flow", target: "acme/issues.create", reads: ["acme/projects.read"], sends: ["acme/issues.create"] },
      {
        kind: "need", contribution: "acme/projects/main", target: "acme/issues.create",
        effect: "send", importance: "important", optional: false, on: { project: "projectId" },
      },
      {
        kind: "need", contribution: "acme/projects/overview", target: "acme/projects.read",
        effect: "read", importance: "ordinary", optional: false,
      },
      { kind: "opens", operation: task, effect: "send", importance: "important", readOnly: false },
    ]],
    ["bob/history", [
      { kind: "background", contribution: "bob/history/refresh", everyMs: 3_600_000 },
      { kind: "flow", target: task, reads: ["acme/projects.read"], sends: ["acme/issues.create", task] },
      {
        kind: "need", contribution: "bob/history/tab", target: "acme/projects.read",
        effect: "read", importance: "ordinary", optional: false,
      },
      {
        kind: "need", contribution: "bob/history/tab", target: task,
        effect: "send", importance: "important", optional: false,
      },
    ]],
    ["carol/rules", [
      { kind: "takes-part", contribution: "carol/rules/count", action: "observe", target: task },
      { kind: "takes-part", contribution: "carol/rules/local", action: "replace", target: task },
      { kind: "takes-part", contribution: "carol/rules/prefix", action: "wrap", target: task },
      { kind: "takes-part", contribution: "carol/rules/shorter", action: "change", target: "bob/history/tab" },
      { kind: "takes-part", contribution: "carol/rules/title", action: "check", target: task },
    ]],
  ])
})

test("7: another order of installation changes nothing", async () => {
  const before = await summarize(caps, chain(), choices)
  const after = await summarize(caps, chain().toReversed(), choices)
  assert.deepEqual([...after], [...before])
  for (const [plugin, items] of after) {
    assert.deepEqual(flowsOf(items), flowsOf(before.get(plugin)))
  }
})
