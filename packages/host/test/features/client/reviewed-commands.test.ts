import assert from "node:assert/strict"
import test from "node:test"
import { CallError } from "@extension-foundation/core/run"
import { createPluginClient } from "../../../src/client/index.ts"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import type { PageAnswers } from "../../../src/features/connections/contracts/messages.ts"
import { FakeTimer, lastAsk, MemoryTransport } from "./transport.ts"

const removalPreview = { preview: "host-issued-removal-review", operation: "host-issued-removal-operation", expiresAt: 12345,
  plugin: "a/plugin", version: "1.0.0", choices: ["keep", "delete"], waits: [],
  keeps: ["ordinary-data", "settings"], alwaysRemoves: ["tokens", "grants"] } as const satisfies PageAnswers["previewRemoval"]

const rollbackPreview = { preview: "host-issued-rollback-review", operation: "host-issued-rollback-operation", expiresAt: 12345,
  source: "retained:before-update", digest: `sha256:${"a".repeat(64)}`, grown: [], waits: [], missing: [], problems: [], permissions: [],
  manifest: { format: 1, id: "a/plugin", version: "1.0.0", title: "A", builtWith: "0.2.0", contributes: [], needs: [],
    opens: { places: [], items: [], operations: [], events: [] }, requires: [], state: [], settings: [], environment: [], files: [] },
  choices: ["keep", "before-update"], rollback: { from: "1.1.0", to: "1.0.0", updatedAt: 100,
    choices: ["keep", "before-update"], oneWay: [], drops: [], affected: [] } } as const satisfies PageAnswers["previewRollback"]

test("reviewed commands send the actual closed Host shapes and preserve its typed results", async t => {
  const transport = new MemoryTransport(), opened = transport.opened()
  const client = createPluginClient({ transport, timer: new FakeTimer() })
  t.after(client.close)
  const peer = await opened
  const preview = client.do.preview({ source: "file:plugin-ñ.tgz" })
  const first = lastAsk(peer)
  assert.deepEqual(first, { kind: "ask", id: first.id, command: "preview", args: { source: "file:plugin-ñ.tgz" } })
  peer.deliver({ kind: "refused", id: first.id, code: "not-allowed", retry: "never" })
  await assert.rejects(preview, error => error instanceof HostError && error.code === "not-allowed")

  const install = client.do.install({ preview: "review-reference", choice: "reuse" })
  const second = lastAsk(peer)
  assert.deepEqual(second, { kind: "ask", id: second.id, command: "install", args: { preview: "review-reference", choice: "reuse" } })
  const selected = { operation: "original-operation", status: "selected", action: "install",
    adoption: "not-established", cleanup: "not-established" } as const satisfies PageAnswers["install"]
  peer.deliver({ kind: "answer", id: second.id, value: selected })
  assert.deepEqual(await install, selected)

  const update = client.do.update({ preview: "reviewed-update-reference" })
  const change = lastAsk(peer)
  assert.deepEqual(change, { kind: "ask", id: change.id, command: "update", args: { preview: "reviewed-update-reference" } })
  const updated = { operation: "update-operation", status: "selected", action: "update",
    adoption: "matched", cleanup: "pending" } as const satisfies PageAnswers["update"]
  peer.deliver({ kind: "answer", id: change.id, value: updated })
  assert.deepEqual(await update, updated)

  const rollbackReview = client.do.previewRollback({ plugin: "a/plugin" })
  const rollbackQuery = lastAsk(peer)
  assert.deepEqual(rollbackQuery, { kind: "ask", id: rollbackQuery.id, command: "previewRollback", args: { plugin: "a/plugin" } })
  peer.deliver({ kind: "answer", id: rollbackQuery.id, value: rollbackPreview })
  const rollbackShown = await rollbackReview
  assert.deepEqual(rollbackShown, rollbackPreview)
  const rollback = client.do.rollback({ preview: rollbackShown.preview, data: "before-update" })
  const rollbackRequest = lastAsk(peer)
  assert.deepEqual(rollbackRequest, { kind: "ask", id: rollbackRequest.id, command: "rollback", args: { preview: rollbackPreview.preview, data: "before-update" } })
  const rolled = { operation: rollbackShown.operation, status: "selected", action: "rollback",
    adoption: "matched", cleanup: "pending" } as const satisfies PageAnswers["rollback"]
  peer.deliver({ kind: "answer", id: rollbackRequest.id, value: rolled })
  assert.deepEqual(await rollback, rolled)

  const removal = client.do.previewRemoval({ plugin: "a/plugin" })
  const review = lastAsk(peer)
  assert.deepEqual(review, { kind: "ask", id: review.id, command: "previewRemoval", args: { plugin: "a/plugin" } })
  peer.deliver({ kind: "answer", id: review.id, value: removalPreview })
  const reviewed = await removal
  assert.deepEqual(reviewed, removalPreview)
  const remove = client.do.remove({ preview: reviewed.preview, choice: "keep" })
  const removalRequest = lastAsk(peer)
  assert.deepEqual(removalRequest, { kind: "ask", id: removalRequest.id, command: "remove", args: { preview: removalPreview.preview, choice: "keep" } })
  const removed = { operation: reviewed.operation, status: "removed", action: "remove", cleanup: "not-established" } as const satisfies PageAnswers["remove"]
  peer.deliver({ kind: "answer", id: removalRequest.id, value: removed })
  assert.deepEqual(await remove, removed)

  const history = client.do.history({ filter: { plugin: "a/plugin", object: { type: "note", id: ["n"] },
    cursor: { scope: "shown-scope", at: 7, id: "last-start" } }, limit: 10 })
  const third = lastAsk(peer)
  assert.deepEqual(third, { kind: "ask", id: third.id, command: "history", args: { filter: {
    plugin: "a/plugin", object: { type: "note", id: ["n"] }, cursor: { scope: "shown-scope", at: 7, id: "last-start" },
  }, limit: 10 } })
  const page = { activities: [], partial: true, next: { scope: "shown-scope", at: 6, id: "next-start" } } as const satisfies PageAnswers["history"]
  peer.deliver({ kind: "answer", id: third.id, value: page })
  assert.deepEqual(await history, page)
})

for (const action of ["install", "update", "rollback", "remove"] as const) test(`a disconnected reviewed ${action} is never replayed; recovery only reads the original operation`, async t => {
  const transport = new MemoryTransport(), timer = new FakeTimer(), opened = transport.opened()
  const client = createPluginClient({ transport, timer })
  t.after(client.close)
  const old = await opened
  let preview = "old-connection-review", operation = "original-operation"
  if (action === "remove") {
    const reviewing = client.do.previewRemoval({ plugin: "a/plugin" })
    old.deliver({ kind: "answer", id: lastAsk(old).id, value: removalPreview })
    const reviewed = await reviewing
    preview = reviewed.preview
    operation = reviewed.operation
  }
  if (action === "rollback") {
    const reviewing = client.do.previewRollback({ plugin: "a/plugin" })
    old.deliver({ kind: "answer", id: lastAsk(old).id, value: rollbackPreview })
    const reviewed = await reviewing
    preview = reviewed.preview
    operation = reviewed.operation
  }
  const submitted = action === "install"
    ? client.do.install({ preview, choice: "fresh" })
    : action === "update" ? client.do.update({ preview })
      : action === "rollback" ? client.do.rollback({ preview, data: "keep" }) : client.do.remove({ preview, choice: "keep" })
  const request = lastAsk(old)
  assert.equal(request.command, action)
  const uncertain = assert.rejects(submitted, error => error instanceof CallError && error.code === "failed" && error.retry === "never")
  old.disconnect()
  await uncertain
  const reconnect = transport.opened()
  timer.advance(1000)
  const fresh = await reconnect
  assert.equal(fresh.messages.filter(message => message.kind === "ask").length, 0)
  const recovery = client.do.operation({ plugin: "a/plugin", operation })
  const query = lastAsk(fresh)
  assert.deepEqual(query, { kind: "ask", id: query.id, command: "operation", args: { plugin: "a/plugin", operation } })
  const pending = { operation, status: "pending", action, stage: "accepted" } as const satisfies PageAnswers["operation"]
  old.deliver({ kind: "answer", id: request.id, value: { operation: "forged-old-result", status: "selected" } })
  fresh.deliver({ kind: "answer", id: query.id, value: pending })
  assert.deepEqual(await recovery, pending)
  assert.deepEqual(fresh.messages.filter(message => message.kind === "ask").map(message => message.command), ["operation"])
})
