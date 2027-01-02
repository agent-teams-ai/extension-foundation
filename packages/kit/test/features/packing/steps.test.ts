import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { generateContract } from "../../../src/features/packing/index.ts"

const manifest = (steps?: readonly { readonly name: string; readonly file: string }[]): Manifest => ({
  format: 1, id: "acme/projects", version: "1.2.0", title: "Projects", builtWith: "0.3.0",
  contributes: [], needs: [], requires: [], settings: [], environment: [],
  files: (steps ?? []).map(({ file }) => ({ path: file, digest: `sha256:${"0".repeat(64)}`, size: 0, purpose: "logic" as const })),
  opens: { places: [], items: [], operations: [], events: [] },
  state: [{
    id: "acme/projects/board", exportName: "board", value: { type: "integer" }, initial: 0, keep: "always", for: "person",
    allow: ["read"], ...(steps === undefined ? {} : { steps }),
  }],
})

test("a contract package of a state with steps is the one of a state without them", () => {
  const plain = generateContract(manifest())
  const stepped = generateContract(manifest([{ name: "first", file: "steps/board.first.js" }]))
  assert.deepEqual(stepped, plain)
})
