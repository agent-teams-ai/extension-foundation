import { createHash } from "node:crypto"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"
import { canonicalJson } from "@extension-foundation/core"
import type { Json, Manifest } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { Header, Pax } from "tar"
import {
  PackagesContract,
  PackageSourcesContract,
} from "../../../src/features/packages/composition/packages.contracts.ts"
import type { PackagesPorts } from "../../../src/features/packages/composition/packages.contracts.ts"
import { packagesGroup } from "../../../src/features/packages/composition/packages.group.ts"
import type { Packages } from "../../../src/features/packages/contracts/packages.ts"
import type { PackageSource } from "../../../src/features/packages/contracts/source.ts"

export const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
export const sha256 = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex")

export interface Entry {
  readonly path: string
  readonly bytes?: Uint8Array
  readonly type?: "File" | "Directory" | "SymbolicLink"
}

/** Writes a tar entry as tools do, without any check, so that a test can build a hostile archive. */
const block = ({ path, bytes = new Uint8Array(), type = "File" }: Entry): readonly Uint8Array[] => {
  const header = new Header({
    path, mode: 0o644, uid: 0, gid: 0, size: bytes.length, mtime: new Date(0), type,
    ...(type === "SymbolicLink" ? { linkpath: "package/a" } : {}),
  })
  const head = new Uint8Array(512)
  header.encode(head)
  const long = header.needPax ? [new Pax({ path }).encode()] : []
  const padding = new Uint8Array((512 - (bytes.length % 512)) % 512)
  return [...long, head, bytes, padding]
}

export const tarball = (entries: readonly Entry[]): Uint8Array =>
  gzipSync(Buffer.concat([...entries.flatMap(block), new Uint8Array(1024)]))

export const logic = encode("export const run = () => 1\n")

export const manifestFor = (files: Readonly<Record<string, Uint8Array>>, extra: Partial<Manifest> = {}): Manifest => ({
  format: 1,
  id: "acme/projects",
  version: "1.0.0",
  title: "Projects",
  builtWith: "0.2.0",
  contributes: [],
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: Object.entries(files).map(([path, bytes]) => ({
    path, digest: `sha256:${sha256(bytes)}`, size: bytes.length, purpose: "logic" as const,
  })),
  ...extra,
})

export const manifestText = (manifest: Manifest): string => {
  const data: Json = JSON.parse(JSON.stringify(manifest))
  return canonicalJson(data)
}

export interface PackageParts {
  readonly files?: Readonly<Record<string, Uint8Array>>
  readonly manifest?: Partial<Manifest>
  /** `package.json` as written, a partial object merged into the right one. */
  readonly packageJson?: Readonly<Record<string, unknown>>
  readonly extra?: readonly Entry[]
  readonly pluginJson?: string
}

export const packageEntries = (parts: PackageParts = {}): readonly Entry[] => {
  const files = parts.files ?? { "logic/main.js": logic }
  const manifest = manifestFor(files, parts.manifest)
  const packageJson = { name: `@${manifest.id}`, version: manifest.version, ...parts.packageJson }
  return [
    { path: "package/package.json", bytes: encode(JSON.stringify(packageJson)) },
    { path: "package/plugin.json", bytes: encode(parts.pluginJson ?? manifestText(manifest)) },
    ...Object.entries(files).map(([path, bytes]) => ({ path: `package/${path}`, bytes })),
    ...(parts.extra ?? []),
  ]
}

export const packageBytes = (parts: PackageParts = {}): Uint8Array => tarball(packageEntries(parts))

/** A real archive file for callers requiring a path; its caller owns cleanup. */
export const archiveFile = async (bytes: Uint8Array) => {
  const root = await mkdtemp(join(tmpdir(), "packages-"))
  const file = join(root, "plugin.tgz")
  const close = () => rm(root, { recursive: true, force: true })
  try { await writeFile(file, bytes) }
  catch (error) { await close(); throw error }
  return { file, close }
}

export const writeArchive = async (bytes: Uint8Array): Promise<string> => {
  const path = join(await mkdtemp(join(tmpdir(), "packages-")), "plugin.tgz")
  await writeFile(path, bytes)
  return pathToFileURL(path).href
}

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [],
  slots: [PackagesContract.slot("packages", required())],
})

const sourcesDeclaration = declareModule({
  moduleId: "extension-foundation/host/package-sources",
  implementationId: "extension-foundation/host/package-sources/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PackageSourcesContract.provide()],
  slots: [],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly packages: Packages } }>()(
  "test/PackagesRoots",
) {}

export const prepareFeature = (sources: readonly PackageSource[] = []) => {
  const provider = implement<PackagesPorts>()(sourcesDeclaration, () =>
    Effect.succeed({ instance: sources, capabilities: { [PackageSourcesContract.id]: sources } }))
  const root = implement<PackagesPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<PackagesPorts>().prepare({
    profileId: "extension-foundation/host/packages/test",
    modules: [provider, group("extension-foundation/host/test", [packagesGroup, root])],
    roots: { feature: root },
  })
}

/** Runs the program over the built module, inside one module lifetime. */
export const withPackages = async <A, E>(
  program: (packages: Packages) => Effect.Effect<A, E>,
  sources: readonly PackageSource[] = [],
): Promise<A> => {
  const result = await prepareFeature(sources)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(Effect.flatMap(Roots, ({ feature }) => program(feature.packages)), result.prepared.layer(Roots)),
  )
}

/** The refusal code of a failed open, or "opened". */
export const outcome = (source: string, sources: readonly PackageSource[] = []): Promise<string> =>
  withPackages((packages) => packages.open(source, new AbortController().signal).pipe(
    Effect.map(() => "opened"),
    Effect.catch((refused) => Effect.succeed(refused.code)),
  ), sources)

/** A source that answers the same bytes to every reference. */
export const fixed = (bytes: Uint8Array): PackageSource => ({ name: "fixed", read: () => Promise.resolve(bytes) })
