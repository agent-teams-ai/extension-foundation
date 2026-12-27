import assert from "node:assert/strict"
import { readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { packedCore, packedHost, packedKit, pnpm, run, temporary } from "../contracts/support.ts"

test("an outside author runs the installed Kit and Host on exact local archives with fresh trial state", async () => {
  const root = await temporary()
  const core = await packedCore()
  const host = await packedHost()
  const kit = await packedKit()
  await writeFile(join(root, "package.json"), JSON.stringify({ name: "trial-author", private: true, type: "module", dependencies: {
    "@extension-foundation/core": core, "@extension-foundation/host": host, "@extension-foundation/kit": kit,
    typebox: "1.4.12", typescript: "7.0.2",
  } }))
  const overrides = Object.entries({ "@extension-foundation/core": core, "@extension-foundation/host": host, "@extension-foundation/kit": kit })
    .map(([name, archive]) => `  ${JSON.stringify(name)}: ${JSON.stringify(archive)}`).join("\n")
  await writeFile(join(root, "pnpm-workspace.yaml"), `overrides:\n${overrides}\n`)
  // Frozen workspace installs do not promise registry metadata for a fresh consumer.
  // Seed from the actual archives with strict peers, then prove offline reconstruction.
  await pnpm(["install", "--prefer-offline", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], root)
  const lock = await readFile(join(root, "pnpm-lock.yaml"), "utf8")
  await rm(join(root, "node_modules"), { recursive: true, force: true })
  await pnpm(["install", "--offline", "--frozen-lockfile", "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"], root)
  assert.equal(await readFile(join(root, "pnpm-lock.yaml"), "utf8"), lock)
  const cli = join(root, "node_modules/@extension-foundation/kit/dist/cli.js")
  const folder = join(root, "plugin")
  await run([cli, "create", folder, "--id", "me/trial"], root)
  const first: unknown = JSON.parse(await run([cli, "try", "--trust-project", folder, "--json"], root))
  const second: unknown = JSON.parse(await run([cli, "try", "--trust-project", folder, "--json"], root))
  const result = (value: unknown): value is { readonly ok: boolean; readonly steps: readonly { readonly value?: unknown }[] } =>
    typeof value === "object" && value !== null && "ok" in value && typeof value.ok === "boolean" && "steps" in value && Array.isArray(value.steps)
  assert.ok(result(first), JSON.stringify(first))
  assert.ok(result(second), JSON.stringify(second))
  assert.equal(first.ok, true, JSON.stringify(first))
  assert.deepEqual(first.steps.map(({ value }) => value), [1])
  assert.deepEqual(second.steps.map(({ value }) => value), [1], "a second process inherits no state")
  const invoke = async (): Promise<Record<string, unknown>> => {
    const value: unknown = JSON.parse(await run(["--input-type=module", "--eval",
      'import { tryPlugin } from "@extension-foundation/kit"; process.stdout.write(JSON.stringify(await tryPlugin({ folder: process.cwd(), trustProject: true })))'], folder))
    assert.ok(typeof value === "object" && value !== null && !Array.isArray(value))
    return Object.fromEntries(Object.entries(value))
  }
  await writeFile(join(folder, "count-up.ts"), 'declare const console: { log: (text: string) => void }; export const run = async () => { for (let i = 0; i < 1500; i++) console.log("x".repeat(8192)); return 7 }')
  const noisy = await invoke()
  assert.equal(noisy.ok, true, JSON.stringify(noisy))
  assert.equal(noisy.complete, false)
  assert.ok(Buffer.byteLength(JSON.stringify(noisy)) < 256 * 1024)
  await writeFile(join(folder, "count-up.ts"), 'declare const process: { exit: (code: number) => never }; export const run = async () => process.exit(0)')
  const ended = await invoke()
  assert.equal(ended.ok, false)
  assert.match(JSON.stringify(ended.problems), /process-ended/u)
  assert.match(JSON.stringify(ended.steps), /steps\[0\]/u)
  // A pending Promise alone lets Node exit. This uncooperative fixture owns a referenced
  // native timer so the real child stays alive until the parent's execution deadline.
  await writeFile(join(folder, "count-up.ts"), 'declare const setInterval: (callback: () => void, milliseconds: number) => unknown; export const run = () => new Promise<number>(() => { setInterval(() => {}, 60000) })')
  const timed = await invoke()
  assert.equal(timed.ok, false)
  assert.match(JSON.stringify(timed.problems), /timeout/u)
  assert.match(JSON.stringify(timed.steps), /steps\[0\]/u)
})
