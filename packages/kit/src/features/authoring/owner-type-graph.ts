import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises"
import { isAbsolute, join } from "node:path"
import { installedPackage } from "../packing/index.ts"
import { runNode } from "./process.ts"
import { typescriptVersion } from "./typecheck.ts"

/** The exact TS7 declaration file set, including its standard libraries, from a canonical NodeNext import. */
export async function inspectOwnerTypes(folder: string, entries: readonly string[], limitMs: number): Promise<readonly string[]> {
  const compiler = await installedPackage(folder, "typescript")
  if (compiler === undefined || compiler.data.version !== typescriptVersion) {
    throw new Error(`owner type graph requires installed TypeScript ${typescriptVersion}`)
  }
  const probe = await mkdtemp(join(folder, ".kit-owner-types-"))
  try {
    const imports = entries.map((entry, index) => `import type * as owner${index} from ${JSON.stringify(entry)};`)
    const types = entries.map((_, index) => `typeof owner${index}`)
    await writeFile(join(probe, "probe.mts"), `${imports.join("\n")}\nexport type Owners = [${types.join(", ")}];\n`)
    await writeFile(join(probe, "tsconfig.json"), JSON.stringify({ compilerOptions: {
      module: "NodeNext", moduleResolution: "NodeNext", noEmit: true, listFiles: true,
      skipLibCheck: false, types: [],
    }, files: ["probe.mts"] }))
    const result = await runNode({ args: [join(compiler.folder, "bin", "tsc"), "--project", join(probe, "tsconfig.json"), "--pretty", "false"], cwd: folder, limitMs })
    if (result === undefined || result.exitCode !== 0) throw new Error("owner declaration graph could not be resolved")
    const lines = result.stdout.split("\n").map((line) => line.trim()).filter(Boolean)
    if (lines.some((line) => !isAbsolute(line))) throw new Error("unexpected owner declaration graph output")
    const probeFile = await realpath(join(probe, "probe.mts"))
    const files = await Promise.all(lines.map((line) => realpath(line)))
    return [...new Set(files.filter((file) => file !== probeFile))].toSorted()
  } finally {
    await rm(probe, { recursive: true, force: true })
  }
}

/** Verify declarations are in admitted package roots and their imports are declared by their owner. */
export async function verifyOwnerTypeEdges(files: readonly string[], roots: readonly string[], toolingRoots: readonly string[]): Promise<void> {
  const { readFile } = await import("node:fs/promises")
  const { dirname, relative } = await import("node:path")
  const { parseSync } = await import("oxc-parser")
  const { readJson } = await import("../packing/index.ts")
  const contained = (root: string, path: string): boolean => {
    const part = relative(root, path)
    return part !== ".." && !part.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) && !isAbsolute(part)
  }
  const packageName = (entry: string): string => {
    const parts = entry.split("/")
    return entry.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0] ?? ""
  }
  const packageRoots = await Promise.all(roots.map((root) => realpath(root)))
  const tools = await Promise.all(toolingRoots.map((root) => realpath(root)))
  for (const file of files) {
    const path = await realpath(file)
    if (tools.some((root) => contained(root, path))) continue
    const owner = packageRoots.filter((root) => contained(root, path)).toSorted((a, b) => b.length - a.length)[0]
    if (owner === undefined) throw new Error(`declaration outside admitted owners: ${path}`)
    const data = await readJson(join(owner, "package.json"))
    if (data === undefined) throw new Error(`owner package is unreadable: ${owner}`)
    const parsed = parseSync(path, await readFile(path, "utf8"), { sourceType: "module" })
    if (parsed.errors.length !== 0) throw new Error(`cannot parse owner declaration: ${path}`)
    if (parsed.comments.some((comment) => comment.value.trimStart().startsWith("/ <reference") || comment.value.trimStart().startsWith("/<reference"))) {
      throw new Error(`unsupported declaration reference: ${path}`)
    }
    const visit = async (node: unknown): Promise<void> => {
      if (typeof node !== "object" || node === null) return
      if (Array.isArray(node)) { for (const child of node) await visit(child); return }
      if ("type" in node && (node.type === "ImportDeclaration" || node.type === "ExportAllDeclaration" ||
        node.type === "ExportNamedDeclaration" || node.type === "TSImportType") && "source" in node && node.source !== null) {
        const source = node.source
        if (typeof source !== "object" || source === null || !("value" in source) || typeof source.value !== "string") {
          throw new Error(`unsupported declaration import: ${path}`)
        }
        const specifier = source.value
        if (specifier.startsWith(".")) {
          if (!contained(owner, join(dirname(path), specifier))) throw new Error(`declaration import leaves owner: ${path}`)
        } else {
          const name = packageName(specifier)
          const declared = [data.dependencies, data.peerDependencies, data.optionalDependencies].some((field) =>
            typeof field === "object" && field !== null && name in field)
          if (!declared) throw new Error(`declaration import ${specifier} is undeclared in ${path}`)
          const found = await installedPackage(owner, name)
          if (found === undefined || found.data.name !== name || !packageRoots.includes(await realpath(found.folder))) {
            throw new Error(`declaration import ${specifier} is outside admitted owners: ${path}`)
          }
        }
      }
      if ("type" in node && node.type === "TSImportEqualsDeclaration") throw new Error(`unsupported declaration import: ${path}`)
      for (const child of Object.values(node)) await visit(child)
    }
    await visit(parsed.program)
  }
}
