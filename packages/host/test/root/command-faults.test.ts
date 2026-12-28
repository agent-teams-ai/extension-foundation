import assert from "node:assert/strict"
import test from "node:test"
import type { Area } from "../../src/index.ts"
import { ann, code, data, install, installAll, open, place, plugins, remove, revisionOf, write } from "./host-support.ts"
import type { Data } from "./host-support.ts"

/** Throws at the n-th storage or files step while armed, once. */
function faulty(given: Data) {
  const armed = { left: 0, hit: false }
  const step = (): void => {
    if (armed.left > 0 && --armed.left === 0) {
      armed.hit = true
      throw new Error("injected")
    }
  }
  const storage: Data["storage"] = {
    installationSlots: {
      session: given.storage.installationSlots.session,
      claim: given.storage.installationSlots.claim,
      release: given.storage.installationSlots.release,
      observe: async (...args) => (step(), given.storage.installationSlots.observe(...args)),
      compare: async (...args) => (step(), given.storage.installationSlots.compare(...args)),
    },
    read: async (kind, key) => (step(), given.storage.read(kind, key)),
    list: async (kind, range) => (step(), given.storage.list(kind, range)),
    save: async (record) => (step(), given.storage.save(record)),
    remove: async (kind, key, expected) => (step(), given.storage.remove(kind, key, expected)),
  }
  const files: Data["files"] = {
    ...given.files,
    put: async (digest, content) => (step(), given.files.put(digest, content)),
  }
  return { armed, data: { ...given, storage, files } }
}

/** What runs, what is stored and what is shown agree. */
async function agrees(area: Area): Promise<void> {
  const views = await area.list()
  const running = views.filter((view) => view.status === "running").map((view) => view.plugin)
  assert.deepEqual(area.items(place).map((entry) => entry.plugin).toSorted(), running)
  const off = new Set(views.filter((view) => !view.enabled).map((view) => view.plugin))
  const present = new Set(views.map((view) => view.plugin))
  const expected = plugins.filter((plugin, index) =>
    plugins.slice(0, index + 1).every((needed) => present.has(needed) && !off.has(needed)))
  assert.deepEqual(running, expected)
}

interface Command {
  readonly name: string
  readonly before: (area: Area) => Promise<void>
  readonly run: (area: Area) => Promise<unknown>
}

const revised = (run: (area: Area, revision: number) => Promise<unknown>) => async (area: Area) =>
  run(area, await revisionOf(area, "bob/b"))

const commands: readonly Command[] = [
  { name: "install", before: async (area) => void (await install(area, "acme/a")), run: (area) => install(area, "bob/b") },
  { name: "disable", before: installAll, run: revised((area, revision) => area.disable("bob/b", revision, ann)) },
  {
    name: "enable",
    before: async (area) => {
      await installAll(area)
      await area.disable("bob/b", await revisionOf(area, "bob/b"), ann)
    },
    run: revised((area, revision) => area.enable("bob/b", revision, ann)),
  },
  { name: "remove keeping data", before: installAll, run: area => remove(area, "bob/b", "keep") },
  { name: "remove deleting data", before: installAll, run: area => remove(area, "bob/b", "delete") },
  { name: "choose", before: installAll, run: (area) => area.choose(place, "acme/a/tab", ann) },
  { name: "order", before: installAll, run: (area) => area.order(place, ["carol/c/tab", "acme/a/tab"], ann) },
]

for (const command of commands) {
  test(`${command.name}: a fault at any step leaves records, plugins and items in agreement`, async () => {
    let injected = 0
    for (let step = 1; ; step += 1) {
      const given = data()
      const world = faulty(given)
      const host = await open(world.data)
      const area = await host.area("notes")
      await command.before(area)
      world.armed.left = step
      const outcome = await code(command.run(area))
      const hit = world.armed.hit
      world.armed.left = 0
      await host.close()
      const reopened = await open({ ...given, storage: given.reopenStorage() })
      await agrees(await reopened.area("notes"))
      await reopened.close()
      if (!hit) {
        assert.equal(outcome, "done")
        break
      }
      injected += 1
    }
    assert.ok(injected > 0, "nothing was injected")
  })
}

test("data asked to be deleted is not read by a new install, wherever the removal stopped", async () => {
  for (let step = 1; ; step += 1) {
    const given = data()
    const world = faulty(given)
    const host = await open(world.data)
    const area = await host.area("notes")
    await install(area, "acme/a")
    await area.call(write, { text: "secret" }, ann)
    const review = await area.previewRemoval("acme/a", ann)
    world.armed.left = step
    await code(area.remove(review.preview, ann, "delete"))
    const hit = world.armed.hit
    world.armed.left = 0
    await host.close()
    const reopened = await open({ ...given, storage: given.reopenStorage() })
    const recovered = await reopened.area("notes")
    if ((await recovered.list()).length > 0) {
      // A fault before acceptance needs fresh consent; an accepted attempt is resumed by cold maintenance.
      await remove(recovered, "acme/a", "delete")
    }
    await install(recovered, "acme/a")
    assert.equal(await recovered.call(write, {}, ann), "empty", `step ${step}`)
    await reopened.close()
    if (!hit) {
      break
    }
  }
})
