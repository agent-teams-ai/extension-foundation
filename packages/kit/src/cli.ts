#!/usr/bin/env node
import { exit, stderr, stdout } from "node:process"
import { parseArgs } from "node:util"
import { checkPlugin, createPlugin, packPlugin } from "./features/authoring/index.ts"
import type { Answer } from "./features/authoring/index.ts"

const usage = `extension-kit create <folder> --id <owner>/<name> [--place <package>#<export>] [--universal]
extension-kit check [<folder>] [--json]
extension-kit pack [<folder>] [--out <folder>] [--json]`

const options = {
  id: { type: "string" }, place: { type: "string" }, universal: { type: "boolean" },
  out: { type: "string" }, json: { type: "boolean" },
} as const

const next = (folder: string, place: string | undefined): string => {
  const added = place === undefined ? "" : ` && npm install --save-dev ${place.split("#").at(0)}`
  return `Next: cd ${JSON.stringify(folder)} && npm install${added} && extension-kit check`
}

const text = (answer: Answer): string => {
  const found = [...answer.problems.map((entry) => ["error", entry] as const),
    ...answer.warnings.map((entry) => ["warning", entry] as const)]
  const lines = found.map(([kind, { code, at, message, fix }]) => `${kind} ${code} ${at}: ${message}\n  ${fix}`)
  const cut = answer.complete ? [] : ["more was found than is shown"]
  return [...lines, ...cut, answer.ok ? "ok" : "failed"].join("\n")
}

const run = async (): Promise<number> => {
  const { values, positionals } = parseArgs({ options, allowPositionals: true })
  const [command, folder = "."] = positionals
  const { id, place, universal, out = ".", json = false } = values
  let answer: Answer
  let after = ""
  if (command === "create" && id !== undefined && positionals.length === 2) {
    answer = await createPlugin({ folder, id, place, universal })
    after = answer.ok ? `\n${next(folder, place)}` : ""
  } else if (command === "check") {
    answer = await checkPlugin({ folder })
  } else if (command === "pack") {
    answer = await packPlugin({ folder, out })
  } else {
    throw new Error(usage)
  }
  stdout.write(`${json ? JSON.stringify(answer) : `${text(answer)}${after}`}\n`)
  return answer.ok ? 0 : 1
}

// Leaving only after the answer is written, so that a pipe gets all of it.
try {
  const code = await run()
  stdout.write("", () => exit(code))
} catch (error) {
  stderr.write(`${error instanceof Error ? error.message : String(error)}\n`, () => exit(2))
}
