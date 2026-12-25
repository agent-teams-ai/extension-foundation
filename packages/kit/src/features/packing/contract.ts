import { createHash } from "node:crypto"
import { canonicalJson, pluginPackageName, withoutTexts } from "@extension-foundation/core"
import type { Json, Manifest } from "@extension-foundation/core"
import { declarationsOf } from "./declarations.ts"
import type { Declarations } from "./declarations.ts"

// The versions of TypeBox whose `Type.Unsafe` the generated code is written for.
const typeboxRange = "^1.4.0"
const contractName = (plugin: string): string => `${pluginPackageName(plugin)}-contract`

/** The data another plugin relies on: what is opened and the state it may read, without the texts of schemas. */
const fingerprintOf = ({ opens, state }: Manifest): string => {
  const data: Json = JSON.parse(JSON.stringify({
    opens: {
      places: opens.places.map((place) => ({ ...place, input: withoutTexts(place.input) })),
      items: opens.items,
      operations: opens.operations.map((operation) =>
        ({ ...operation, input: withoutTexts(operation.input), output: withoutTexts(operation.output) })),
      events: opens.events.map((event) => ({ ...event, data: withoutTexts(event.data) })),
    },
    state: state.filter((entry) => entry.allow.includes("read")).map((entry) => ({
      ...entry,
      value: withoutTexts(entry.value),
      ...(entry.key === undefined ? {} : { key: withoutTexts(entry.key) }),
    })),
  }))
  return `sha256:${createHash("sha256").update(canonicalJson(data)).digest("hex")}`
}

const code = (lines: readonly string[]): string => `${lines.join("\n")}\n`

const moduleFile = ({ imports, exports }: Declarations): string => code([
  "// Generated from the manifest of the plugin. Do not edit.",
  "import * as core from \"@extension-foundation/core\"",
  "import { Type } from \"typebox\"",
  ...imports.map(({ alias, from }) => `import * as ${alias} from ${JSON.stringify(from)}`),
  ...exports.map(({ name, value }) => `export const ${name} = ${value}`),
])

const typesFile = ({ imports, exports }: Declarations): string => code([
  "// Generated from the manifest of the plugin. Do not edit.",
  "import type * as core from \"@extension-foundation/core\"",
  ...imports.map(({ alias, from }) => `import type * as ${alias} from ${JSON.stringify(from)}`),
  ...exports.map(({ name, type }) => `export declare const ${name}: ${type}`),
  "export {}",
])

const packageFile = (manifest: Manifest, { imports }: Declarations): string => {
  const peers = {
    "@extension-foundation/core": `^${manifest.builtWith}`,
    typebox: typeboxRange,
    ...Object.fromEntries(imports.map(({ from, range }) => [from, range])),
  }
  return canonicalJson({
    name: contractName(manifest.id),
    version: manifest.version,
    type: "module",
    exports: { ".": { types: "./index.d.ts", default: "./index.js" } },
    peerDependencies: peers,
  })
}

/**
 * The files of the contract package of a plugin. They depend only on the data of the manifest, so that
 * generating again and comparing the bytes tells whether a package is current.
 */
export function generateContract(manifest: Manifest): ReadonlyMap<string, Uint8Array> {
  const declarations = declarationsOf(manifest, contractName)
  const files = {
    "package.json": packageFile(manifest, declarations),
    "index.js": moduleFile(declarations),
    "index.d.ts": typesFile(declarations),
    "contract.json": canonicalJson(
      { format: 1, plugin: manifest.id, version: manifest.version, fingerprint: fingerprintOf(manifest) }),
  }
  return new Map(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)]))
}
