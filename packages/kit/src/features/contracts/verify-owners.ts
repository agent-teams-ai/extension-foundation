import { extname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { Manifest, ManifestContractReference, NeedUse, Problem } from "@extension-foundation/core"
import { inspectOwnerGraph } from "../authoring/owner-graph.ts"
import { matchesOwnerRuntime } from "../authoring/owner-runtime-graph.ts"
import { executionProblem } from "../authoring/execution.ts"
import type { ProjectExecution } from "../authoring/execution.ts"
import { runProbe } from "../authoring/sandbox.ts"
import { problem } from "../authoring/answer.ts"
import { installedPackage, packageContent, readJson } from "../packing/index.ts"

interface Item { readonly reference: ManifestContractReference; readonly use: NeedUse; readonly contract: string }
const closureKey = (entries: ManifestContractReference["closure"]): string =>
  JSON.stringify(entries.map(({ path, version, digest, absent }) => [path, version ?? null, digest ?? null, absent === true]))
const refused = (message: string): readonly Problem[] => [problem("contract-owner-unverified", "archive", message,
  "install the recorded owner contracts, review them and retry with --trust-project")]

/** Verify a managed archive's selected live exports before producing any managed SDK. */
export async function verifyOwners(folder: string, manifest: Manifest, execution: ProjectExecution): Promise<readonly Problem[]> {
  const items: Item[] = []
  for (const operation of manifest.opens.operations) for (const reference of operation.contractReferences?.entries ?? []) {
    if ("local" in reference) continue
    const use = operation.uses.find((item) => item.id === reference.id)
    const need = manifest.needs.find((item) => item.id === reference.id)
    if (use === undefined || need === undefined) return refused("an owner reference has no recorded need")
    items.push({ reference, use, contract: need.contract })
  }
  if (items.length === 0) return []
  const stopped = executionProblem(execution)
  if (stopped !== undefined) return [stopped]
  if (items.some(({ reference }) => reference.id.startsWith("kitverify/probe/"))) return refused("the probe namespace conflicts with an owner")
  const uniqueByEntry = new Map<string, ManifestContractReference>()
  for (const { reference } of items) {
    const previous = uniqueByEntry.get(reference.entry)
    if (previous !== undefined && (previous.package !== reference.package || previous.version !== reference.version ||
      previous.digest !== reference.digest || closureKey(previous.closure) !== closureKey(reference.closure))) {
      return refused("the archive records conflicting owner identities")
    }
    uniqueByEntry.set(reference.entry, reference)
  }
  const unique = [...uniqueByEntry.values()]
  const project = await readJson(join(folder, "package.json"))
  const fields = [project?.dependencies, project?.devDependencies, project?.peerDependencies]
  if (unique.some(({ package: name }) => !fields.some((field) => typeof field === "object" && field !== null && name in field))) {
    return refused("an owner is not declared by this project")
  }
  const graphs: Awaited<ReturnType<typeof inspectOwnerGraph>>[] = []
  const check = async () => {
    const all = []
    for (const ref of unique) {
      const owner = await installedPackage(folder, ref.package)
      if (owner === undefined || owner.data.name !== ref.package || owner.data.version !== ref.version ||
        await packageContent(owner.folder) !== ref.digest) throw new Error("the installed owner differs from the archive")
      const graph = await inspectOwnerGraph(folder, owner.folder, ref.package, ref.entry)
      if (closureKey(graph.closure) !== closureKey(ref.closure)) throw new Error("the owner dependency graph differs from the archive")
      all.push(graph)
    }
    return all
  }
  try { graphs.push(...await check()) } catch { return refused("the installed owner graph cannot be verified") }
  const entries = unique.map((ref) => ref.entry)
  const rows = items.map(({ reference, use, contract }) => ({ owner: entries.indexOf(reference.entry), path: reference.path,
    id: reference.id, kind: reference.kind, use, contract }))
  const guard = fileURLToPath(new URL(`../authoring/guard${extname(import.meta.url)}`, import.meta.url))
  const checked = await runProbe({ folder, limitMs: 30000, ...execution, at: "archive", subject: "the owner contracts", files: "the owner exports",
    checkGraph: (inputs) => graphs.every((graph) => matchesOwnerRuntime(graph.runtime, inputs, guard)),
    entry: (marker, effects) => [
      `import { createHash } from "node:crypto"`,
      `import { defineOperation, definePlugin, describePlugin, isDescribed } from "@extension-foundation/core"`,
      `import { effects } from ${JSON.stringify(effects)}`,
      ...entries.map((entry, index) => `import * as owner${index} from ${JSON.stringify(entry)}`),
      `const owners = [${entries.map((_, index) => `owner${index}`).join(",")}];`,
      `const rows = ${JSON.stringify(rows)}; let ok = true;`,
      `const candidates = owners.flatMap((owner) => Object.values(owner).flatMap((value) => {`,
      ` if (isDescribed(value)) return [value]; if (typeof value !== "object" || value === null || Array.isArray(value)) return [];`,
      ` return Object.values(Object.getOwnPropertyDescriptors(value)).flatMap((property) => "value" in property && isDescribed(property.value) ? [property.value] : []); }));`,
      `for (const row of rows) { try {`,
      ` let value = owners[row.owner][row.path[0]]; for (const key of row.path.slice(1)) { const d = Object.getOwnPropertyDescriptor(value, key); if (!d || !("value" in d)) throw Error(); value = d.value; }`,
      ` if (!isDescribed(value) || value.id !== row.id || value.kind !== row.kind) throw Error();`,
      ` const matches = candidates.filter((candidate) => candidate.id === row.id && candidate.kind === row.kind); if (matches.length !== 1 || matches[0] !== value) throw Error();`,
      ` if (row.use.on !== undefined) value = value.on(row.use.on);`,
      ` const options = {}; for (const key of ["only", "optional", "why"]) if (row.use[key] !== undefined) options[key] = row.use[key];`,
      ` if (Object.keys(options).length) value = value.with(options);`,
      ` const op = defineOperation("kitverify/probe/check", { input: {type:"object"}, output:{type:"object"}, uses:[value] });`,
      ` const result = describePlugin({ plugin: definePlugin({id:"kitverify/probe",contributes:[]}), definitions:[["check",op]],`,
      ` identity:{version:"1.0.0",title:"Probe",builtWith:"0.2.0"}, fileOf:()=>undefined, viewOf:()=>undefined, installed:[], environment:[], files:[], sha256:(s)=>createHash("sha256").update(s).digest("hex") });`,
      ` if (!result.ok || result.manifest.needs.find((need)=>need.id===row.id)?.contract !== row.contract) throw Error();`,
      ` } catch { ok = false; break; } }`,
      `process.stdout.write("\\n" + ${JSON.stringify(marker)} + JSON.stringify({ok, effects}));`,
    ].join("\n"),
  })
  if ("problems" in checked) return checked.problems
  const result = checked.reported
  if (typeof result !== "object" || result === null || !("ok" in result) || result.ok !== true ||
    !("effects" in result) || !Array.isArray(result.effects) || result.effects.length !== 0) return refused("an owner export does not match the recorded descriptor")
  try {
    const after = await check()
    if (JSON.stringify(graphs) !== JSON.stringify(after)) return refused("an owner graph changed during verification")
  } catch { return refused("an owner graph changed during verification") }
  return []
}
