import assert from "node:assert/strict"
import test from "node:test"
import { capability, contribution, found, manifest, namesOf, operation } from "./support.ts"

const deepFreeze = <T>(value: T): T => {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

const owner = manifest("acme/projects", {
  opens: {
    places: [{ id: "acme/projects/tabs", exportName: "tabs", kind: "tab", input: {}, renamedFrom: ["acme/projects/pages"] }],
    operations: [operation("acme/projects/create", { renamedFrom: ["acme/projects/add"] })],
  },
})
const user = (uses: string, target: string) => manifest("bob/history", {
  contributes: [contribution("bob/history/tab", target, [{ id: uses }])],
  needs: [{ id: uses, contract: "c" }],
  opens: {
    items: [{ id: "bob/history/item", exportName: "item", place: target, kind: "tab", input: {}, allow: [] }],
    operations: [operation("bob/history/run", { uses: [{ id: uses }, { id: "acme/projects/add" }] })],
  },
})

test("references get the current names, also after several renames", async () => {
  const names = await namesOf([capability("app/projects.read", { renamedFrom: ["app/projects.get", "app/projects.look"] })])
  const given = deepFreeze([owner, user("app/projects.get", "acme/projects/pages")])
  const before = structuredClone(given)
  const { manifests, rename } = names.current(given)
  const current = manifests.at(1)
  assert.deepEqual(current, {
    ...user("app/projects.read", "acme/projects/tabs"),
    opens: {
      ...user("app/projects.read", "acme/projects/tabs").opens,
      operations: [operation("bob/history/run", { uses: [{ id: "app/projects.read" }, { id: "acme/projects/create" }] })],
    },
  })
  assert.equal(rename("app/projects.look"), "app/projects.read")
  assert.equal(rename("acme/projects/add"), "acme/projects/create")
  assert.equal(rename("no/such"), "no/such")
  assert.deepEqual(given, before)
})

test("an old name that exists or is claimed twice is not renamed", async () => {
  const names = await namesOf([
    capability("app/a.read", { renamedFrom: ["app/b.read"] }),
    capability("app/b.read", { renamedFrom: ["app/a.read"] }),
  ])
  const first = manifest("x/one", {
    opens: { operations: [operation("x/one/new", { renamedFrom: ["x/one/kept", "x/one/shared"] }), operation("x/one/kept")] },
  })
  const second = manifest("x/two", { opens: { operations: [operation("x/two/new", { renamedFrom: ["x/one/shared"] })] } })
  const { rename } = names.current([first, second])
  for (const id of ["x/one/kept", "x/one/shared", "app/a.read", "app/b.read"]) assert.equal(rename(id), id)
  assert.deepEqual(found(names.check("test", first, [second])), [
    ["name-taken", "x/one/new", "x/one/kept"], ["name-taken", "x/one/new", "x/one/shared"],
  ])
  assert.deepEqual(found(names.check("test", second, [first])), [["name-taken", "x/two/new", "x/one/shared"]])
  // An update of an installed plugin does not clash with its older self.
  assert.deepEqual(found(names.check("test", second, [second])), [])
})
