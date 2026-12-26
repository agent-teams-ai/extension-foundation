import { readFile } from "node:fs/promises"
import { parseSync } from "oxc-parser"

/** What the code of some files names, without what only passes names on: imports, re-exports, `defineNeeds`. */
export interface Usage {
  /** Identifiers, keys and texts; an imported name counts under the name it was exported with. */
  readonly names: ReadonlySet<string>
  /** Definitions of these files: the ID and the name of the constant. */
  readonly defined: ReadonlyMap<string, string>
  /** `ctx` is indexed by a computed key, so that any need may be used. */
  readonly computed: boolean
}

interface Node {
  readonly type: string
  readonly name?: unknown
  readonly value?: unknown
  readonly computed?: unknown
  readonly id?: unknown
  readonly init?: unknown
  readonly key?: unknown
  readonly callee?: unknown
  readonly object?: unknown
  readonly property?: unknown
  readonly local?: unknown
  readonly imported?: unknown
  readonly declaration?: unknown
  readonly specifiers?: unknown
  readonly arguments?: unknown
}

interface Found {
  readonly names: Set<string>
  readonly defined: Map<string, string>
  readonly aliases: Map<string, string>
  computed: boolean
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"

const nameOf = (node: unknown): string | undefined =>
  isNode(node) && typeof node.name === "string" ? node.name : undefined

const textOf = (node: unknown): string | undefined =>
  isNode(node) && typeof node.value === "string" ? node.value : undefined

const listOf = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : []

const childrenOf = (node: Node): readonly unknown[] => Object.values(node).flat()

const wrappers = new Set(["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression", "TSInstantiationExpression"])

/** `define...("id", ...)`, however the function is reached. */
const definedId = (init: unknown): string | undefined => {
  if (!isNode(init) || init.type !== "CallExpression") return undefined
  return textOf(listOf(init.arguments).at(0))
}

const isComputedContext = (node: Node): boolean =>
  node.type === "MemberExpression" && node.computed === true && nameOf(node.object) === "ctx"
  && textOf(node.property) === undefined

const importsOf = (node: Node, found: Found): void => {
  for (const specifier of listOf(node.specifiers).filter(isNode)) {
    const local = nameOf(specifier.local)
    const imported = nameOf(specifier.imported) ?? textOf(specifier.imported)
    if (local !== undefined && imported !== undefined) found.aliases.set(local, imported)
  }
}

/** The parts of a node that are code of their own; a declared name is not a use of it. */
const inner = (node: Node, found: Found): readonly unknown[] => {
  if (node.type === "ImportDeclaration") {
    importsOf(node, found)
    return []
  }
  if (node.type === "ExportAllDeclaration") return []
  if (node.type === "ExportNamedDeclaration") return [node.declaration]
  if (node.type.startsWith("TS") && !wrappers.has(node.type)) return []
  if (node.type === "CallExpression" && nameOf(node.callee) === "defineNeeds") return []
  if (node.type !== "VariableDeclarator" || nameOf(node.id) === undefined) return childrenOf(node)
  const id = definedId(node.init)
  if (id !== undefined) found.defined.set(id, nameOf(node.id) ?? "")
  return [node.init]
}

const visit = (node: unknown, found: Found): void => {
  if (!isNode(node)) return
  if (isComputedContext(node)) found.computed = true
  const name = node.type === "Identifier" || node.type === "JSXIdentifier" ? nameOf(node) : undefined
  const named = name ?? (node.type === "Literal" ? textOf(node) : undefined)
  if (named !== undefined) found.names.add(found.aliases.get(named) ?? named)
  for (const child of inner(node, found)) visit(child, found)
}

export async function usageOf(files: readonly string[]): Promise<Usage> {
  const found: Found = { names: new Set(), defined: new Map(), aliases: new Map(), computed: false }
  for (const file of files) {
    found.aliases.clear()
    const { program } = parseSync(file, await readFile(file, "utf8"), { sourceType: "module" })
    visit(program, found)
  }
  return found
}
