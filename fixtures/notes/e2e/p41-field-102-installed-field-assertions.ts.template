// Plug into the separate real installed-browser TEST after its owner wires the gates.
// The loader, real Field, area and SQLite lifetime remain owned by that TEST.
import assert from 'node:assert/strict'
import type { Page } from 'playwright'
import type { Area, Subject } from '@extension-foundation/host'
import { readLabel } from '@bob/history-contract'
import type { holdBobLabelWrite } from './owner-storage-gate.ts'
import type { observeBobSave } from './transport-gate.ts'

type SaveFrames = ReturnType<typeof observeBobSave>
type OwnerGate = ReturnType<typeof holdBobLabelWrite>
// This must observe the W2/React post-processing of this specific receipt, not merely on.message.
type Delivery = { readonly receiptProcessed: (id: number) => Promise<void> }
type Input = { readonly page: Page; readonly area: Area; readonly person: Subject; readonly frames: SaveFrames }
const open = [{ type: 'test/project', id: ['P7'] }] as const
const read = ({ area, person }: Input) => bounded(area.callTyped(readLabel, {}, person, { open }), 'typed-read')
// Observation deadlines do not cancel the real operation or permit disposal of its owner.
async function bounded<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`p41-${label}-unresolved`)), 30000)
    })])
  } finally { if (timer !== undefined) clearTimeout(timer) }
}
async function firstAnswer(frames: SaveFrames, id: number): Promise<void> {
  const terminal = await bounded(Promise.race([
    frames.held.then(() => ({ kind: 'answer' as const })),
    frames.refused.then(refusal => ({ kind: 'refused' as const, ...refusal })),
  ]), 'first-terminal')
  if (terminal.kind === 'refused') {
    const code = ['denied', 'unavailable', 'timeout', 'cancelled', 'failed', 'unsupported', 'bad-value'].includes(terminal.code) ? terminal.code : 'other'
    const retry = ['never', 'later', 'after-grant'].includes(terminal.retry) ? terminal.retry : 'invalid-retry'
    throw new Error(`p41-save-refused id=${id} code=${code} retry=${retry}`)
  }
}
const fieldOf = ({ page }: Input) => page.getByLabel('History label', { exact: true })
const selection = (input: ReturnType<typeof fieldOf>) => input.evaluate(element => {
  if (!(element instanceof HTMLInputElement)) throw new Error('p41-not-native-input')
  const root = element.getRootNode()
  if (!(root instanceof Document) && !(root instanceof ShadowRoot)) throw new Error('p41-input-root')
  return { value: element.value, start: element.selectionStart, end: element.selectionEnd,
    direction: element.selectionDirection, focused: root.activeElement === element }
})

/** Pending negative test: delivery must prove receipt-specific W2/React processing. */
export async function heldAnswer(input: Input, delivery: Delivery): Promise<void> {
  const field = fieldOf(input)
  let armed = false
  try {
  input.frames.holdFirstAnswer()
  armed = true
  assert.equal((await read(input)).value, '')
  await field.focus()
  await field.press('a')
  const a = await bounded(input.frames.first, 'first-dispatch')
  await firstAnswer(input.frames, a) // the genuine Host answer or actual refusal
  const committedA = await read(input)
  assert.equal(committedA.value, 'a')
  await field.press('b')
  const before = await selection(field)
  assert.equal(before.value, 'ab')
  assert.equal(before.focused, true)
  assert.equal(input.frames.count(), 1)
  input.frames.releaseAnswer()
  await bounded(delivery.receiptProcessed(a), 'receipt-a') // owner-proven receipt-specific W2/React processing
  assert.deepEqual(await selection(field), before)
  const b = await bounded(input.frames.second, 'second-dispatch')
  await bounded(input.frames.secondAnswer, 'second-answer')
  await bounded(delivery.receiptProcessed(b), 'receipt-b')
  const current = await read(input)
  assert.equal(current.value, 'ab')
  assert.ok(current.revision > committedA.revision)
  assert.deepEqual(await selection(field), before)
  } finally {
    // Return custody of the real answer even if an assertion or read fails.
    if (armed) input.frames.releaseOrDisarm()
  }
}

/** The owner gate must be wired at real PluginStorage.save before opening the app. */
export async function queuedUnknownRefusal(input: Input, storage: OwnerGate): Promise<void> {
  const field = fieldOf(input)
  let entered = false
  try {
    await field.focus()
    await field.press('a')
    await bounded(input.frames.first, 'first-dispatch')
    await bounded(storage.entered, 'storage-entered') // real Host reached this exact owner-state write
    entered = true
    await field.press('b')
    assert.equal((await selection(field)).value, 'ab')
    assert.equal(input.frames.count(), 1)
    const refusal = await bounded(input.frames.refused, 'native-refusal') // actual Host refusal, not a test-generated frame
    assert.ok(refusal.code.length > 0)
    await input.page.getByText('History label save outcome is unknown; further edits are paused', { exact: true }).waitFor()
    assert.equal(await field.isDisabled(), true)
    assert.equal(input.frames.count(), 1) // queued B never entered the transport
    const reset = input.page.getByRole('button', { name: 'Reset label', exact: true })
    assert.equal(await reset.isEnabled(), true)
    await reset.click()
    assert.equal(input.frames.count(), 1)
    // This is a current owner observation, not proof of physical settlement.
    await read(input)
  } finally {
    if (entered) {
      storage.release()
      const settled = await bounded(storage.settled, 'physical-settlement')
      assert.equal(settled.kind, 'returned')
      if (settled.kind === 'returned') assert.equal(settled.result.saved, true)
      // The caller owns application and connection close; it must require complete + settled.
    } else {
      // No selected owner write entered; avoid leaving a future gate held during cleanup.
      storage.release()
    }
  }
  await read(input) // only now is the physical outcome of that selected save known
}

/** Positive installed slice; it does not claim that an invisible stale receipt was processed by W2. */
export async function resetAndFreshEdit(input: Input, delivery: {
  readonly processed: (id: number) => Promise<void>
  readonly stateObserved: (revision: number) => Promise<void>
}): Promise<void> {
  const field = fieldOf(input)
  let armed = false
  try {
    input.frames.holdFirstAnswer()
    armed = true
    assert.equal((await read(input)).value, '')
    await field.focus()
    await field.press('a')
    const a = await bounded(input.frames.first, 'first-dispatch')
    await firstAnswer(input.frames, a)
    const committed = await read(input)
    assert.equal(committed.value, 'a')
    // This observes the real state frame after the existing synchronous client projection.
    await bounded(delivery.stateObserved(committed.revision), 'state-projection')
    await field.press('b')
    assert.equal((await selection(field)).value, 'ab')
    assert.equal(input.frames.count(), 1)
    await input.page.getByRole('button', { name: 'Reset label', exact: true }).click()
    const node = await field.elementHandle()
    if (node === null) throw new Error('p41-input-detached')
    try {
      await input.page.waitForFunction(element => element instanceof HTMLInputElement && element.value === 'a', node, { timeout: 10000 })
      input.frames.releaseAnswer()
      await bounded(delivery.processed(a), 'answer-delivery')
      await input.page.waitForFunction(element => element instanceof HTMLInputElement && !element.disabled, node, { timeout: 10000 })
      await field.focus()
      await field.press('End')
      await field.press('c')
      const before = await selection(field)
      assert.equal(before.value, 'ac')
      assert.equal(before.focused, true)
      const c = await bounded(input.frames.second, 'fresh-dispatch')
      await bounded(input.frames.secondAnswer, 'fresh-answer')
      await bounded(delivery.processed(c), 'fresh-delivery')
      const saved = await read(input)
      assert.equal(saved.value, 'ac')
      assert.ok(saved.revision > committed.revision)
      await bounded(delivery.stateObserved(saved.revision), 'fresh-state-projection')
      assert.deepEqual(await selection(field), before)
    } finally { await node.dispose() }
  } finally {
    if (armed) input.frames.releaseOrDisarm()
  }
}
