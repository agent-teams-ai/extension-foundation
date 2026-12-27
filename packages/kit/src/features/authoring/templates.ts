import { readdir, readFile } from "node:fs/promises"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"
import { typescriptVersion } from "./typecheck.ts"

export interface Written {
  readonly id: string
  readonly universal: boolean
  readonly place?: { readonly package: string; readonly name: string } | undefined
}

// The versions the kit was released with.
const versions = { core: "0.2.0", host: "0.2.0", typebox: "1.4.12", react: "19.3.1", reactTypes: "19.3.4" }

const templates = fileURLToPath(new URL("../../../templates/", import.meta.url))

const readFolder = async (name: string): Promise<readonly (readonly [string, string])[]> => {
  const folder = join(templates, name)
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  return await Promise.all(entries.filter((entry) => entry.isFile()).map(async (entry) => {
    const path = join(entry.parentPath, entry.name)
    const target = relative(folder, path).replaceAll("\\", "/").replace(/\.tmpl$/u, "")
    return [target, await readFile(path, "utf8")] as const
  }))
}

const packageJson = ({ id, place }: Written): string => {
  const view = place === undefined ? {} : {
    "@types/react": versions.reactTypes, react: versions.react, "react-dom": versions.react,
  }
  const devDependencies = {
    "@extension-foundation/core": versions.core, "@extension-foundation/host": versions.host, ...view, typebox: versions.typebox, typescript: typescriptVersion,
  }
  const name = id.slice(id.indexOf("/") + 1)
  const displayName = `${name.charAt(0).toUpperCase()}${name.slice(1)}`
  const data = { name: `@${id}`, displayName, version: "1.0.0", private: true, type: "module", devDependencies }
  return `${JSON.stringify(data, null, 2)}\n`
}

const viewParts = ({ place, universal }: Written): Readonly<Record<string, string>> => {
  if (place === undefined) return { __VIEW_IMPORTS__: "", __VIEW__: "" }
  const file = universal ? "./views/view.tsx" : "./view.tsx"
  return {
    __VIEW_IMPORTS__: `import { ${place.name} } from "${place.package}"\nimport { needs } from "./needs.ts"\n`,
    __VIEW__: `    ${place.name}.add("view", { title: "Count", uses: needs, view: () => import("${file}") }),\n`,
  }
}

/** The files of a new plugin by their path below its folder. */
export async function pluginFiles(written: Written): Promise<ReadonlyMap<string, string>> {
  const { id, universal, place } = written
  const view = place === undefined ? [] : (await readFolder("view"))
    .map(([path, text]) => [universal ? `views/${path}` : path, text] as const)
  const entries = [...await readFolder("common"), ...await readFolder(universal ? "universal" : "flat"), ...view]
  const values = {
    ...viewParts(written), __ID__: id,
    __LOGIC__: universal ? "../logic/" : "./", __NEEDS__: universal ? "../" : "./",
  }
  const filled = (text: string): string =>
    Object.entries(values).reduce((result, [key, value]) => result.replaceAll(key, value), text)
  return new Map([["package.json", packageJson(written)], ...entries.map(([path, text]) => [path, filled(text)] as const)])
}
