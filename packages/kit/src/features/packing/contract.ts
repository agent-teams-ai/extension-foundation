import { createHash } from "node:crypto"
import { canonicalJson, isVersion, manifestText, pluginPackageName, readManifest, withoutTexts } from "@extension-foundation/core"
import type { Json, Manifest, ManifestContractReference } from "@extension-foundation/core"
import { ContractReferenceError, declarationsOf, settingsContractOf } from "./declarations.ts"
import type { Declaration } from "./declarations.ts"

// The versions of TypeBox whose `Type.Unsafe` the generated code is written for.
const typeboxRange = "^1.4.0"
const contractName = (plugin: string): string => `${pluginPackageName(plugin)}-contract`

/** The data another plugin relies on: what is opened and the state it may read, without the texts of schemas. */
const fingerprintOf = ({ opens, state, needs, publicSettings }: Manifest): string => {
  const used = new Set(opens.operations.flatMap((operation) => operation.uses.map((use) => use.id)))
  const needed = needs.filter((entry) => used.has(entry.id))
  const data: Json = JSON.parse(JSON.stringify({
    opens: {
      places: opens.places.map((place) => ({ ...place, input: withoutTexts(place.input) })),
      items: opens.items.map((item) => ({ ...item, input: withoutTexts(item.input) })),
      operations: opens.operations.map(({ contractReferences: _references, ...operation }) =>
        ({ ...operation, input: withoutTexts(operation.input), output: withoutTexts(operation.output) })),
      events: opens.events.map((event) => ({ ...event, data: withoutTexts(event.data) })),
    },
    ...(needed.length === 0 ? {} : { needs: needed }),
    ...(opens.operations.some((operation) => operation.uses.some((use) => use.id === "host/settings")) && publicSettings !== undefined ? { publicSettings } : {}),
    state: state.filter((entry) => entry.allow.includes("read")).map((entry) => ({
      ...entry,
      // How the owner changes its stored data is no part of what others rely on.
      steps: undefined,
      value: withoutTexts(entry.value),
      ...(entry.key === undefined ? {} : { key: withoutTexts(entry.key) }),
    })),
  }))
  return `sha256:${createHash("sha256").update(canonicalJson(data)).digest("hex")}`
}

const code = (lines: readonly string[]): string => `${lines.join("\n")}\n`

const moduleFile = (exports: readonly Declaration[], imports: readonly (readonly [string, string])[], settings: string | undefined): string => code([
  "// Generated from the manifest of the plugin. Do not edit.",
  "import * as $core from \"@extension-foundation/core\"",
  "import { Type as $Type } from \"typebox\"",
  ...imports.map(([entry, alias]) => `import * as ${alias} from ${JSON.stringify(entry)}`),
  ...(settings === undefined ? [] : [`const $settings = ${settings}`]),
  ...exports.map(({ name, value }) => `export const ${name} = ${value}`),
])

const typesFile = (exports: readonly Declaration[], imports: readonly (readonly [string, string])[], withOnly: boolean): string => code([
  "// Generated from the manifest of the plugin. Do not edit.",
  "import type * as $core from \"@extension-foundation/core\"",
  ...imports.map(([entry, alias]) => `import type * as ${alias} from ${JSON.stringify(entry)}`),
  ...(withOnly ? ["type $WithOnly<T> = T extends { with(...args: infer _A): infer R; with(...args: infer _B): infer _S } ? R : never"] : []),
  ...exports.map(({ name, type }) => `export declare const ${name}: ${type}`),
  "export {}",
])

const packageFile = (manifest: Manifest, dependencies: Readonly<Record<string, string>>): string => canonicalJson({
  name: contractName(manifest.id),
  version: manifest.version,
  type: "module",
  exports: { ".": { types: "./index.d.ts", default: "./index.js" } },
  peerDependencies: { "@extension-foundation/core": `^${manifest.builtWith}`, typebox: typeboxRange },
  ...(Object.keys(dependencies).length === 0 ? {} : { dependencies }),
})

/**
 * The files of the contract package of a plugin. They depend only on the data of the manifest, so that
 * generating again and comparing the bytes tells whether a package is current.
 */
export function generateContract(manifest: Manifest): ReadonlyMap<string, Uint8Array> {
  const refs = manifest.opens.operations.flatMap((operation) => operation.contractReferences?.entries ?? [])
    .filter((reference): reference is ManifestContractReference => !("local" in reference))
  const versions = new Map<string, string>()
  const digests = new Map<string, string>()
  for (const ref of refs) {
    const previous = versions.get(ref.package)
    const digest = digests.get(ref.package)
    if (!isVersion(ref.version) || ref.package === contractName(manifest.id) ||
      (previous !== undefined && previous !== ref.version) || (digest !== undefined && digest !== ref.digest)) {
      throw new ContractReferenceError(manifest.id, ref.id, `owner identity for "${ref.id}" is conflicting or cyclic`)
    }
    versions.set(ref.package, ref.version)
    digests.set(ref.package, ref.digest)
  }
  for (const operation of manifest.opens.operations) for (const reference of operation.contractReferences?.entries ?? []) {
    if (!("local" in reference) || reference.kind !== "operation") continue
    const target = manifest.opens.operations.find((item) => item.id === reference.id)
    const need = manifest.needs.find((item) => item.id === reference.id)
    if (target === undefined || need === undefined) throw new ContractReferenceError(operation.id, reference.id, `missing local operation "${reference.id}"`)
    const shape: Json = { input: withoutTexts(target.input), output: withoutTexts(target.output) }
    const contract = `sha256:${createHash("sha256").update(canonicalJson(shape)).digest("hex")}`
    if (need.contract !== contract) throw new ContractReferenceError(operation.id, reference.id, `local operation "${reference.id}" has a different contract`)
  }
  const entries = [...new Set(refs.map((ref) => ref.entry))].toSorted()
  const imports = entries.filter((entry) => entry !== "@extension-foundation/core").map((entry, index) => [entry, `$dependency${index}`] as const)
  const aliases = new Map<string, string>([["@extension-foundation/core", "$core"], ...imports])
  const declarations = declarationsOf(manifest, aliases)
  const checked = readManifest(new TextEncoder().encode(manifestText(manifest)))
  if (!checked.ok || checked.ignored.length > 0) throw new ContractReferenceError(manifest.id, "", "the contract input is not a valid manifest")
  const files = {
    "package.json": packageFile(manifest, Object.fromEntries([...versions].filter(([name]) => name !== "@extension-foundation/core").toSorted(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))),
    "index.js": moduleFile(declarations, imports, settingsContractOf(manifest)?.value),
    "index.d.ts": typesFile(declarations, imports, manifest.opens.operations.some((operation) => operation.uses.some((use) => use.only !== undefined))),
    "contract.json": canonicalJson(
      { format: 1, plugin: manifest.id, version: manifest.version, fingerprint: fingerprintOf(manifest) }),
  }
  return new Map(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)]))
}
