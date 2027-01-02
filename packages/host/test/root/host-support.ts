import { schedule } from "../../src/features/running/index.ts"
import { nodeTransport, systemResolve } from "../../src/features/network/adapters/node-request.ts"
import type { Json, Manifest, ManifestContribution, ManifestState } from "@extension-foundation/core"
import { HostError, oneOwner, openHost, snapshotPackage, verifiedResource } from "../../src/index.ts"
import type {
  Area, Capabilities, Host, PackageSource, PluginFiles, PluginHistory, PluginStorage, Rights, SecretStore, Subject,
} from "../../src/index.ts"
import { createMemoryHistory, createMemorySecrets, createMemoryStorage, createMemoryStorageBacking } from "../../src/testing.ts"
import { encode, packageBytes, sha256 } from "../features/packages/support.ts"

/** The production adapters remain native Effect ports, including under TestClock. */
export const nativeInputs = Object.freeze({
  collections: { "extension-foundation/host/application-collections": [] },
  schedule: { "extension-foundation/host/schedule-source": Object.freeze({ schedule }) },
  networkSend: { "extension-foundation/host/network-send": Object.freeze({ send: nodeTransport({ resolve: systemResolve }) }) },
})

export const ann: Subject = { kind: "person", id: "ann" }
export const place = "acme/a/tabs"
export const plugins = ["acme/a", "bob/b", "carol/c"] as const
export const write = "acme/a/write"
export const note = "acme/a/note"

const item = (plugin: string): ManifestContribution => ({
  id: `${plugin}/tab`, action: "add", target: place, fields: {}, uses: [],
  views: [{ web: "views/tab.js", styles: "shared", html: false }],
})
const handle: ManifestContribution = {
  id: "acme/a/main", action: "handle", target: write, fields: {}, uses: [], file: "logic/write.js",
}
const state: ManifestState = { id: note, value: { type: "string" }, initial: "empty", keep: "always", for: "everyone", allow: [] }
const requires = (plugin: string) => ({ plugin, range: "^1.0.0", contributions: [], optional: false })

const shapes: Readonly<Record<string, Partial<Manifest>>> = {
  "acme/a": {
    contributes: [item("acme/a"), handle],
    state: [state],
    opens: {
      places: [], items: [], events: [],
      operations: [{ id: write, exportName: "write", input: {}, output: {}, allow: [], uses: [] }],
    },
  },
  "bob/b": { contributes: [item("bob/b")], requires: [requires("acme/a")] },
  "carol/c": { contributes: [item("carol/c")], requires: [requires("bob/b")] },
}

/** The bytes of one test plugin; `extra` changes the manifest. */
export const archiveOf = (plugin: string, extra: Partial<Manifest> = {}, extraFiles: Readonly<Record<string, Uint8Array>> = {}): Uint8Array => {
  const files = { "logic/write.js": encode("export const run = () => null\n"), "views/tab.js": encode("export function mount() {}\n"), ...extraFiles }
  const inventory: Manifest["files"] = Object.entries(files).map(([path, bytes]): Manifest["files"][number] => ({
    path, digest: `sha256:${sha256(bytes)}`, size: bytes.length, purpose: path.startsWith("views/") ? "view" : "logic",
  }))
  return packageBytes({ files, manifest: { id: plugin, title: plugin, files: inventory, ...shapes[plugin], ...extra } })
}

export interface Ctx {
  readonly state: (state: { readonly id: string }) => {
    readonly read: () => Promise<Json>
    readonly set: (value: Json) => Promise<void>
  }
}

// The logic file of the test plugins: writes the input when there is one, answers what is stored.
const run = async (input: { readonly text?: string }, ctx: Ctx) => {
  if (input.text !== undefined) {
    await ctx.state({ id: note }).set(input.text)
  }
  return ctx.state({ id: note }).read()
}

export const memoryFiles = (): PluginFiles => {
  const kept = new Map<string, ReadonlyMap<string, Uint8Array>>()
  return {
    put: async (contents) => {
      const checked = snapshotPackage(contents)
      kept.set(checked.digest, checked.files)
    },
    read: async (file, signal) => verifiedResource(file, kept.get(file.packageDigest)?.get(file.path), signal),
    load: async (digest) => {
      if (!kept.has(digest)) {
        throw new Error("no such package")
      }
      return { run }
    },
    remove: async (digest) => {
      kept.delete(digest)
    },
  }
}

export const capabilities: Capabilities = { list: () => [], run: async () => null }

export interface Data {
  readonly rights?: Rights
  readonly storage: PluginStorage
  readonly files: PluginFiles
  readonly history: PluginHistory
  readonly secrets: SecretStore
  /** The capabilities of the application; none by default. */
  readonly capabilities?: Capabilities
  readonly applicationCollections?: readonly import("../../src/features/actions/index.ts").ApplicationCollection[]
  /** What the source `mem:<plugin>` answers. */
  readonly archives: Map<string, Uint8Array>
  /** Optional metadata listing for the `mem` source. */
  readonly versions?: PackageSource["versions"]
}

export const data = (): Data & { readonly reopenStorage: () => PluginStorage } => {
  const backing = createMemoryStorageBacking()
  return {
    storage: createMemoryStorage(backing),
    reopenStorage: () => createMemoryStorage(backing),
    files: memoryFiles(), history: createMemoryHistory(), secrets: createMemorySecrets(),
    archives: new Map(plugins.map((plugin) => [plugin, archiveOf(plugin)])),
  }
}

export const open = (given: Data): Promise<Host> => {
  const source: PackageSource = {
    name: "mem",
    read: async (reference) => {
      const bytes = given.archives.get(reference.slice("mem:".length))
      if (bytes === undefined) {
        throw new Error("no such archive")
      }
      return bytes
    },
    ...(given.versions === undefined ? {} : { versions: given.versions }),
  }
  return openHost({
    storage: given.storage, files: given.files, capabilities: given.capabilities ?? capabilities, sources: [source], rights: given.rights ?? oneOwner(ann.id),
    history: given.history, secrets: given.secrets,
    ...(given.applicationCollections === undefined ? {} : { applicationCollections: given.applicationCollections }),
  })
}

export const install = async (area: Area, plugin: string, choice: "fresh" | "reuse" = "fresh") =>
  area.install((await area.preview(`mem:${plugin}`, ann)).preview, ann, choice)

export const remove = async (area: Area, plugin: string, choice: "keep" | "delete", by: Subject = ann) => {
  const review = await area.previewRemoval(plugin, by)
  return area.remove(review.preview, by, choice)
}

export const installAll = async (area: Area): Promise<void> => {
  for (const plugin of plugins) {
    await install(area, plugin)
  }
}

export const revisionOf = async (area: Area, plugin: string): Promise<number> =>
  (await area.list()).find((view) => view.plugin === plugin)?.revision ?? 0

export const code = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
    return "done"
  } catch (error) {
    return error instanceof HostError ? error.code : String(error)
  }
}
