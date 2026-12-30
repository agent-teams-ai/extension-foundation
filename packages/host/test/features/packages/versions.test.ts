import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { withPackages } from "./support.ts"

test("unsupported listing never opens file archives", async () => {
  assert.deepEqual(await withPackages((packages) => packages.versions("file:/unused.tgz", new AbortController().signal)), [])
})

test("metadata cache coalesces equivalent references without archive execution", async () => {
  let reads = 0
  const source = {
    name: "metadata",
    read: () => Promise.reject(new Error("must not read archives")),
    versionKey: () => "same-visibility/package",
    versions: async () => { reads += 1; return [{ version: "1.2.0", reference: "metadata:p@1.2.0", at: 0 }] },
  }
  await withPackages((packages) => Effect.forEach(["metadata:p@1.0.0", "metadata:p@1.1.0"],
    (reference) => packages.versions(reference, new AbortController().signal), { concurrency: 2 }), [source])
  assert.equal(reads, 1)
})

test("metadata timeout retains permits until ignored-abort Promises actually settle", async () => {
  const seen: AbortSignal[] = []
  let unresolved = 0
  let peak = 0
  const settle: (() => void)[] = []
  const source = {
    name: "slowmetadata",
    read: () => Promise.reject(new Error("must not download")),
    versions: (_reference: string, signal: AbortSignal): Promise<readonly never[]> => {
      seen.push(signal)
      unresolved += 1
      peak = Math.max(peak, unresolved)
      return new Promise((resolve) => { settle.push(() => { unresolved -= 1; resolve([]) }) })
    },
  }
  const answers = await withPackages((packages) => Effect.gen(function*() {
    const work = Effect.forEach(Array.from({ length: 8 }, (_, i) => `slowmetadata:${i}`),
      (ref) => Effect.flip(packages.versions(ref, new AbortController().signal)), { concurrency: 8 })
    const fiber = yield* Effect.forkChild(work)
    yield* TestClock.adjust("30 seconds")
    return yield* Fiber.join(fiber)
  }).pipe(Effect.provide(TestClock.layer())), [source])
  assert.equal(answers.length, 8)
  assert.ok(answers.every((failure) => failure.code === "offline"))
  assert.ok(seen.every((signal) => signal.aborted))
  assert.equal(peak, 4)
  assert.equal(unresolved, 4)
  assert.equal(seen.length, 4)
  settle.forEach((resolve) => resolve())
})


test("provider cancellation before the restored waiter starts still aborts cooperative I/O", async () => {
  let receivedAbort = false
  let settled = false
  const source = {
    name: "immediatecancel",
    read: () => Promise.reject(new Error("metadata only")),
    versions: (_reference: string, signal: AbortSignal): Promise<readonly never[]> => {
      const pending = new Promise<readonly never[]>((resolve) => {
        signal.addEventListener("abort", () => {
          receivedAbort = true
          settled = true
          resolve([])
        }, { once: true })
      })
      const fiber = Fiber.getCurrent()
      assert.ok(fiber, "provider runs in the masked request fiber")
      fiber.interruptUnsafe()
      return pending
    },
  }
  const result = await withPackages((packages) => Effect.exit(
    packages.versions("immediatecancel:x", new AbortController().signal),
  ), [source])
  assert.ok(Exit.isFailure(result))
  assert.equal(receivedAbort, true)
  assert.equal(settled, true)
})
