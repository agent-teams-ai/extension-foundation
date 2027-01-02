/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { generateContract } from "../../../src/features/packing/index.ts"

test("contract generation preserves action semantics and first-place fields", () => {
  const manifest: Manifest = {
    format: 1, id: "a/b", version: "1.0.0", title: "B", builtWith: "0.3.0", contributes: [], needs: [],
    opens: { places: ["menu-action", "page", "settings-section", "widget", "panel"].map((kind, index) => ({ id: `a/b/p${index}`, exportName: `p${index}`, kind, input: { type: "object", properties: {} } })), items: [], operations: [], events: [] },
    requires: [], state: [{ id: "a/b/status", exportName: "status", value: { type: "string" }, initial: "ready", keep: "always", for: "person", allow: ["read"] }], settings: [], environment: [], files: [],
  }
  const files = generateContract(manifest)
  const text = (path: string): string => {
    const bytes = files.get(path)
    assert.ok(bytes !== undefined, path)
    return new TextDecoder().decode(bytes)
  }
  assert.deepEqual(text("index.d.ts").split("\n").filter((line) => line.startsWith("export declare")), [
    'export declare const p0: $core.ActionPlace<{  }, { title: string; icon?: string }>',
    'export declare const p1: $core.Place<{  }, { title: string; icon?: string; path?: string }>',
    'export declare const p2: $core.Place<{  }, { title: string }>',
    'export declare const p3: $core.Place<{  }, { title: string }>',
    'export declare const p4: $core.Place<{  }, { title: string; icon?: string }>',
    'export declare const status: $core.ReadableState<void, string, "a/b/status">',
  ])
  assert.deepEqual([...text("index.js").matchAll(/kind: (\$core\.\w+)/gu)].map((match) => match[1]),
    ["$core.menuAction", "$core.page", "$core.settingsSection", "$core.widget", "$core.panel"])
  assert.ok(text("index.js").includes('export const status = $core.defineReadableState("a/b/status", { value: $Type.Unsafe({"type":"string"}), initial: "ready" })'))
})
