import { readFile } from "node:fs/promises"
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path"
import type { BuiltView } from "@extension-foundation/core"
import { build } from "esbuild"
import type { BuildOptions, Plugin } from "esbuild"
import { parseSync } from "oxc-parser"
import { mountModules, viewKind } from "./entry.ts"
import { reactRange } from "./react-range.ts"
import { finishStyles, moduleStyles, namePrefix } from "./styles.ts"

export interface BuildViewsOptions {
  /** The author's package. `entry` is relative to it and its `package.json` has the dev dependencies. */
  readonly packageRoot: string
  readonly pluginId: string
  /** The contribution name. */
  readonly name: string
  /** The position in the `view` list, from 1. */
  readonly index: number
  readonly styles: "shared" | "own" | "frame"
}

export interface BuiltViews { readonly files: ReadonlyMap<string, Uint8Array>; readonly view: BuiltView }

export const inlined = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".woff", ".woff2", ".ttf", ".otf"]
const sharedExternals = ["react", "react/jsx-runtime", "@extension-foundation/core/ui/react"]

/** An external stays an `import`; a `require` of it, as CommonJS code makes, would throw when `shared.js` loads. */
const importedExternals: Plugin = {
  name: "kit-shared-externals",
  setup(build) {
    build.onResolve({ filter: /^(react|react\/jsx-runtime|@extension-foundation\/core\/ui\/react)$/ }, ({ path, kind, importer }) =>
      kind !== "require-call" ? undefined : {
        errors: [{ text: `shared-require: \`require("${path}")\` in ${basename(importer)} cannot run in shared.js; ` +
          "a component must not use `react-dom` or a CommonJS package that needs React" }],
      })
  },
}

interface Bundle { readonly js: Uint8Array; readonly css?: Uint8Array }

async function bundle(root: string, prefix: string, entry: string, options: BuildOptions): Promise<Bundle> {
  const { outputFiles = [] } = await build({
    absWorkingDir: root, entryPoints: [entry], outdir: "out", entryNames: "view", bundle: true, write: false,
    format: "esm", platform: "browser", target: "es2022", jsx: "automatic", logLevel: "silent",
    define: { "process.env.NODE_ENV": `"production"` },
    loader: Object.fromEntries(inlined.map((extension) => [extension, "dataurl" as const])),
    ...options,
    plugins: [moduleStyles(root, prefix), ...(options.plugins ?? [])],
  })
  const js = outputFiles.find((file) => file.path.endsWith(".js"))
  if (js === undefined) throw new Error(`${entry}: esbuild wrote no script`)
  const css = outputFiles.find((file) => file.path.endsWith(".css"))
  return { js: js.contents, ...(css && { css: css.contents }) }
}

/** The exports of the entry and the author's own source files; packages stay outside. */
async function inspect(root: string, file: string): Promise<{ exported: readonly string[]; sources: readonly string[] }> {
  const { metafile } = await build({
    absWorkingDir: root, entryPoints: [file], outdir: "out", bundle: true, write: false, metafile: true, format: "esm",
    platform: "browser", packages: "external", jsx: "automatic", logLevel: "silent",
    loader: Object.fromEntries(inlined.map((extension) => [extension, "empty" as const])),
  })
  const exported = Object.values(metafile.outputs).find((output) => output.entryPoint !== undefined)?.exports ?? []
  return { exported, sources: Object.keys(metafile.inputs).sort() }
}

// Whether the author's own files draw elements of the page, not only standard components.
const languages: ReadonlyMap<string, "tsx" | "jsx"> = new Map([[".tsx", "tsx"], [".jsx", "jsx"], [".js", "jsx"]])

function findsTag(node: unknown): boolean {
  if (typeof node !== "object" || node === null) return false
  if ("type" in node && node.type === "JSXOpeningElement" && "name" in node && isElementName(node.name)) return true
  return Object.values(node).some(findsTag)
}

// As JSX itself decides: a lowercase name is an element of the page, everything else a component.
function isElementName(name: unknown): boolean {
  if (typeof name !== "object" || name === null || !("type" in name)) return false
  if (name.type === "JSXNamespacedName") return true
  if (name.type !== "JSXIdentifier" || !("name" in name) || typeof name.name !== "string") return false
  return name.name.charAt(0) !== name.name.charAt(0).toUpperCase()
}

/** Whether one of these files of the author draws an element of the page itself. */
async function hasElementTag(root: string, files: readonly string[]): Promise<boolean> {
  for (const file of files) {
    const lang = languages.get(extname(file))
    if (lang === undefined) continue
    const { program } = parseSync(file, await readFile(resolve(root, file), "utf8"), { lang })
    if (findsTag(program)) return true
  }
  return false
}

const readJson = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, "utf8")) as T

/** A pnpm catalog keeps the version outside the manifest; the installed React is what the view is built with. */
async function installedReact(folder: string): Promise<string> {
  try {
    return (await readJson<{ version: string }>(join(folder, "node_modules", "react", "package.json"))).version
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
    if (dirname(folder) === folder) throw new Error("the dev dependency \"react\" is not installed", { cause: error })
    return installedReact(dirname(folder))
  }
}

async function authorReact(root: string): Promise<string> {
  const manifest = await readJson<{ devDependencies?: { readonly react?: string } }>(join(root, "package.json"))
  const declared = manifest.devDependencies?.react
  return reactRange(declared?.startsWith("catalog:") ? await installedReact(root) : declared)
}

interface Built { readonly web: Bundle; readonly shared?: Bundle; readonly react?: string }

async function forms(root: string, prefix: string, file: string, component: boolean): Promise<Built> {
  if (!component) return { web: await bundle(root, prefix, file, { minify: true }) }
  const react = await authorReact(root)
  const web = await bundle(root, prefix, "kit:mount", { minify: true, plugins: [mountModules(root, `./${file}`)] })
  return { react, web, shared: await bundle(root, prefix, file, { external: sharedExternals, plugins: [importedExternals] }) }
}

export async function buildViews(entry: string, options: BuildViewsOptions): Promise<BuiltViews> {
  const root = resolve(options.packageRoot)
  const file = relative(root, resolve(root, entry)).split(sep).join("/")
  const prefix = namePrefix(options.pluginId)
  const { exported, sources } = await inspect(root, file)
  const { web, shared, react } = await forms(root, prefix, file, viewKind(exported, file) === "component")
  const css = (shared ?? web).css
  const style = css && finishStyles(css, { prefix, styles: options.styles })

  const base = `views/${options.name}.${options.index}`
  const files = new Map([[`${base}.web.js`, web.js]])
  if (shared) files.set(`${base}.shared.js`, shared.js)
  if (style) files.set(`${base}.css`, new TextEncoder().encode(style))
  const view: BuiltView = {
    web: `${base}.web.js`,
    ...(shared && { shared: `${base}.shared.js` }),
    ...(style && { style: `${base}.css` }),
    ...(react && { react }),
    html: await hasElementTag(root, sources),
  }
  return { files, view }
}
