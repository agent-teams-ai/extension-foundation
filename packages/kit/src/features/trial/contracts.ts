import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import { Type } from "typebox"
import { Compile } from "typebox/compile"
import type { Static } from "typebox"
import { problem, runProbe } from "../authoring/index.ts"
import type { ProjectExecution } from "../authoring/index.ts"
import { describePackages } from "../contracts/index.ts"

const jsonSchema = Type.Record(Type.String(), Type.Unknown())
const identity = Type.Object({ type: Type.String(), id: Type.Array(Type.String()), revision: Type.Optional(Type.String()) })
const capability = Type.Object({ id: Type.String(), effect: Type.Enum(["read", "change", "send", "run"]), input: jsonSchema, output: jsonSchema,
  contract: Type.String(), object: Type.Optional(identity), returns: Type.Optional(identity), listed: Type.Optional(Type.Literal(true)),
  only: Type.Optional(Type.Object({ schema: jsonSchema, required: Type.Boolean() })), renamedFrom: Type.Optional(Type.Array(Type.String())) })
const inventory = Type.Object({ capabilities: Type.Array(capability), events: Type.Array(Type.Object({ id: Type.String(), data: jsonSchema })) }, { additionalProperties: false })
const check = Compile(inventory)
const isInventory = (value: unknown): value is Static<typeof inventory> => check.Check(value)
const sibling = fileURLToPath(new URL(`./native${extname(import.meta.url)}`, import.meta.url))

/** Reuse H1's admission and decoder; presentation shortening is deliberately absent from native descriptors. */
export async function trialContracts(folder: string, execution: ProjectExecution) {
  const found = await describePackages({ folder, ...execution })
  if (!found.ok) return { problems: found.problems }
  if (!found.complete) return { problems: [problem("contracts-incomplete", "package.json", "the contract list was cut", "reduce the trial's direct dependencies")] }
  const names = [...new Set(found.described.map((entry) => entry.package))]
  const result = await runProbe({ folder, ...execution, limitMs: 30_000, at: "package.json", subject: "trial contracts", files: "contract packages",
    entry: (marker, guard) => [
      `import { effects } from ${JSON.stringify(guard)}`,
      `import { reportNative } from ${JSON.stringify(sibling)}`,
      ...names.map((name, index) => `import * as p${index} from ${JSON.stringify(name)}`),
      `reportNative(${JSON.stringify(marker)}, [${names.map((_, index) => `p${index}`).join(",")}], effects)`,
    ].join("\n"),
  })
  if ("problems" in result) return result
  if (!isInventory(result.reported)) return { problems: [problem("bad-report", "package.json", "native contract descriptions were incomplete", "check the installed contract packages")] }
  return { contracts: result.reported }
}
