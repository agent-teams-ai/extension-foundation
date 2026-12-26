// A throwaway author package. It stands under the kit package, so that `react` and the core resolve.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { buildViews } from "../../../src/features/views/index.ts"
import type { BuildViewsOptions } from "../../../src/features/views/index.ts"

const scratch = fileURLToPath(new URL("../../../.cache/", import.meta.url))
const reactDependencies = { react: "^19.3.1", "react-dom": "^19.3.1" }

export interface Author {
  readonly root: string
  readonly build: (entry: string, options?: Partial<BuildViewsOptions>) => ReturnType<typeof buildViews>
  readonly remove: () => Promise<void>
}

export async function author(
  files: Readonly<Record<string, string>>,
  devDependencies: Readonly<Record<string, string>> = reactDependencies,
  parent: string = scratch,
): Promise<Author> {
  await mkdir(parent, { recursive: true })
  const root = await mkdtemp(join(parent, "views-"))
  const all = { "package.json": JSON.stringify({ name: "@test/author", type: "module", devDependencies }), ...files }
  for (const [path, text] of Object.entries(all)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), text)
  }
  return {
    root,
    build: (entry, options) => buildViews(entry, {
      packageRoot: root, pluginId: "test/plugin", name: "panel", index: 1, styles: "shared", ...options,
    }),
    remove: () => rm(root, { recursive: true, force: true }),
  }
}

export function text(files: ReadonlyMap<string, Uint8Array>, suffix: string): string {
  for (const [path, bytes] of files) if (path.endsWith(suffix)) return new TextDecoder().decode(bytes)
  throw new Error(`no ${suffix} among ${[...files.keys()].join(", ")}`)
}
