// The style file of a view: names that could meet those of another plugin get the plugin's prefix.
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { dirname, join, relative, sep } from "node:path"
import type { Plugin } from "esbuild"
import { transform } from "lightningcss"
import type { Declaration, Selector, TokenOrValue } from "lightningcss"

export const namePrefix = (pluginId: string): string =>
  `p${createHash("sha256").update(pluginId).digest("hex").slice(0, 8)}_`

/** `*.module.css`: the classes are renamed, the script gets the map of names. */
export function moduleStyles(packageRoot: string, prefix: string): Plugin {
  const sheets = new Map<string, string>()
  return {
    name: "kit-module-css",
    setup(build) {
      build.onLoad({ filter: /\.module\.css$/, namespace: "file" }, async ({ path }) => {
        const file = relative(packageRoot, path).split(sep).join("/")
        const { code, names } = renameClasses(file, await readFile(path), prefix)
        sheets.set(file, code)
        const load = JSON.stringify(`module-css:${file}`)
        return { contents: `import ${load}\nexport default ${JSON.stringify(names)}`, loader: "js" }
      })
      build.onResolve({ filter: /^module-css:/ }, ({ path }) => ({ path: path.slice(11), namespace: "module-css" }))
      build.onLoad({ filter: /.*/, namespace: "module-css" }, ({ path }) =>
        ({ contents: sheets.get(path) ?? "", loader: "css", resolveDir: join(packageRoot, dirname(path)) }))
    },
  }
}

function renameClasses(filename: string, source: Uint8Array, prefix: string) {
  const result = transform({
    filename, code: source,
    cssModules: {
      pattern: `${prefix}[hash]_[local]`, animation: false, grid: false, container: false, customIdents: false,
      dashedIdents: false,
    },
  })
  const names = Object.entries(result.exports ?? {}).sort(([left], [right]) => (left < right ? -1 : 1)).map(([local, entry]) => {
    const composed = entry.composes.map((other) => {
      if (other.type === "dependency") throw new Error(`${filename}: \`composes\` from another file is not supported`)
      return other.name
    })
    return [local, [entry.name, ...composed].join(" ")]
  })
  return { code: new TextDecoder().decode(result.code), names: Object.fromEntries(names) as Record<string, string> }
}

type Kind = "animation" | "font"
type Names = ReadonlyMap<Kind, Set<string>>
const noNames = (): Names => new Map([["animation", new Set<string>()], ["font", new Set<string>()]])

const readers: ReadonlyMap<string, Kind> = new Map(
  [["animation", "animation"], ["animation-name", "animation"], ["font", "font"], ["font-family", "font"]])

interface Survey { readonly declared: Names; readonly variables: Names; page: boolean }

const onPage = (selector: Selector): boolean => selector.some((part) =>
  (part.type === "type" && /^(body|html)$/i.test(part.name)) ||
  (part.type === "pseudo-class" && part.kind === "root") ||
  ("selectors" in part && Array.isArray(part.selectors) && part.selectors.some((inner) => Array.isArray(inner) && onPage(inner))))

/** The names that this CSS declares, the variables that its references read, and rules on the page itself. */
function survey(code: Uint8Array): Survey {
  const found: Survey = {
    declared: noNames(), variables: noNames(), page: false,
  }
  const read = (kind: Kind, tokens: readonly TokenOrValue[]): void => {
    for (const token of tokens) {
      if (token.type !== "var") continue
      found.variables.get(kind)?.add(token.value.name.ident)
      read(kind, token.value.fallback ?? [])
    }
  }
  transform({
    filename: "view.css", code,
    visitor: {
      Rule: {
        keyframes(rule) { found.declared.get("animation")?.add(rule.value.name.value) },
        "font-face"(rule) {
          for (const property of rule.value.properties) {
            if (property.type === "font-family") found.declared.get("font")?.add(String(property.value))
          }
        },
      },
      Declaration(declaration) {
        if (declaration.property !== "unparsed") return
        const kind = readers.get(declaration.value.propertyId.property)
        if (kind !== undefined) read(kind, declaration.value.value)
      },
      Selector(selector) { found.page ||= onPage(selector) },
    },
  })
  return found
}

type Rename = (kind: Kind, name: string) => string

/** A family of several words may stand unquoted: a run of identifiers is one name. */
function renameTokens(tokens: readonly TokenOrValue[], kind: Kind, names: Names, rename: Rename): TokenOrValue[] {
  const result: TokenOrValue[] = []
  let run: TokenOrValue[] = []
  const word = (token: TokenOrValue): string =>
    token.type === "token" && (token.value.type === "ident" || token.value.type === "string") ? token.value.value : " "
  const renamed = (token: TokenOrValue): TokenOrValue =>
    token.type === "token" && (token.value.type === "ident" || token.value.type === "string")
      ? { type: "token", value: { type: token.value.type, value: rename(kind, token.value.value) } }
      : token
  const space = (token: TokenOrValue): boolean => token.type === "token" && token.value.type === "white-space"
  const flush = (): void => {
    const start = run.findIndex((token) => !space(token))
    const end = run.findLastIndex((token) => !space(token))
    const whole = run.slice(start, end + 1).map(word).join("")
    if (start >= 0 && end > start && names.get(kind)?.has(whole)) {
      result.push(...run.slice(0, start), { type: "token", value: { type: "string", value: rename(kind, whole) } },
        ...run.slice(end + 1))
    } else result.push(...run.map(renamed))
    run = []
  }
  for (const token of tokens) {
    if (space(token) || word(token) !== " ") { run.push(token); continue }
    flush()
    if (token.type !== "var" || token.value.fallback == null) { result.push(token); continue }
    const fallback = renameTokens(token.value.fallback, kind, names, rename)
    result.push({ type: "var", value: { ...token.value, fallback } })
  }
  flush()
  return result
}

/**
 * lightningcss reads back its own `var()` only without `from: null`, so the key is dropped. A declaration that keeps
 * every name is left as it was written.
 */
function changed(before: Declaration, after: Declaration | undefined): Declaration | undefined {
  if (after === undefined || JSON.stringify(after) === JSON.stringify(before)) return undefined
  return JSON.parse(JSON.stringify(after), (key, value: unknown) => (key === "from" && value === null ? undefined : value)) as Declaration
}

function renameDeclaration(declaration: Declaration, names: Names, variables: Names, rename: Rename): Declaration | undefined {
  const animation = <N extends { type: string; value?: string }>(name: N): N =>
    name.value === undefined ? name : { ...name, value: rename("animation", name.value) }
  const family = (name: string): string => rename("font", name)
  switch (declaration.property) {
    case "animation":
      return { ...declaration, value: declaration.value.map((one) => ({ ...one, name: animation(one.name) })) }
    case "animation-name": return { ...declaration, value: declaration.value.map(animation) }
    case "font-family": return { ...declaration, value: declaration.value.map(family) }
    case "font": return { ...declaration, value: { ...declaration.value, family: declaration.value.family.map(family) } }
    case "unparsed": {
      const kind = readers.get(declaration.value.propertyId.property)
      if (kind === undefined) return undefined
      return { ...declaration, value: { ...declaration.value, value: renameTokens(declaration.value.value, kind, names, rename) } }
    }
    case "custom": {
      const { name } = declaration.value
      let value = declaration.value.value
      for (const kind of ["animation", "font"] as const) {
        if (variables.get(kind)?.has(name)) value = renameTokens(value, kind, names, rename)
      }
      return { ...declaration, value: { name, value } }
    }
    default: return undefined
  }
}

function renameNames(code: Uint8Array, { declared, variables }: Survey, prefix: string): string {
  const rename: Rename = (kind, name) => (declared.get(kind)?.has(name) ? prefix + name : name)
  const result = transform({
    filename: "view.css", code,
    visitor: {
      Rule: {
        keyframes: (rule) => ({
          type: "keyframes",
          value: { ...rule.value, name: { ...rule.value.name, value: rename("animation", rule.value.name.value) } },
        }),
        "font-face": (rule) => ({
          type: "font-face",
          value: {
            ...rule.value,
            properties: rule.value.properties.map((property) => property.type === "font-family"
              ? { ...property, value: rename("font", String(property.value)) } : property),
          },
        }),
      },
      Declaration: (declaration) => changed(declaration, renameDeclaration(declaration, declared, variables, rename)),
    },
  })
  return new TextDecoder().decode(result.code)
}

// Top-level rules only, as lightningcss prints them: these work in a document, not inside `@scope` or a shadow root.
const documentRule = /^@(?:property [^{]*|font-face )\{\n(?: .*\n|\n)*?\}\n/gm

function documentFirst(css: string): string {
  const rules = css.match(documentRule)
  return rules === null ? css : `/* document */\n${rules.join("")}/* view */\n${css.replace(documentRule, "")}`
}

export function finishStyles(css: Uint8Array, options: { prefix: string; styles: "shared" | "own" | "frame" }): string {
  const found = survey(css)
  if (found.page && options.styles === "shared") {
    throw new Error("page-style: shared styles cannot have rules on `body`, `html` or `:root`")
  }
  return documentFirst(renameNames(css, found, options.prefix))
}
