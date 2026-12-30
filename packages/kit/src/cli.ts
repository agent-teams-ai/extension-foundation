#!/usr/bin/env node
import nodeProcess, { exit, stderr, stdout } from "node:process"
import { parseArgs } from "node:util"
import { checkPlugin, createPlugin, packPlugin } from "./features/authoring/index.ts"
import type { Answer } from "./features/authoring/index.ts"
import { tryPlugin } from "./features/trial/index.ts"
import { describedKinds, describePackages, useContract } from "./features/contracts/index.ts"
import type { Described, DescribedKind, UseAnswer } from "./features/contracts/index.ts"

const usage = `extension-kit create <folder> --id <owner>/<name> [--place <package>#<export>] [--universal]
extension-kit check --trust-project [<folder>] [--against <archive.tgz>] [--json]
extension-kit pack --trust-project [<folder>] [--out <folder>] [--json]
extension-kit describe --trust-project [<package> ...] [--folder <folder>] [--kind ${describedKinds.join("|")}] [--find <text>] [--json]
extension-kit try --trust-project [<folder>] [--plan <try.json>] [--with <archive.tgz> ...] [--json]
extension-kit use <owner>/<name>[@<version>] | <archive.tgz> [--folder <folder>] [--trust-project] [--json]`

const options = {
  "trust-project": { type: "boolean" },
  against: { type: "string" },
  id: { type: "string" }, place: { type: "string" }, universal: { type: "boolean" },
  plan: { type: "string" }, with: { type: "string", multiple: true },
  out: { type: "string" }, json: { type: "boolean" },
  folder: { type: "string" }, kind: { type: "string" }, find: { type: "string" },
} as const

const next = (folder: string, place: string | undefined): string => {
  const added = place === undefined ? "" : ` && npm install --save-dev ${place.split("#").at(0)}`
  return `Next: cd ${JSON.stringify(folder)} && npm install${added}\nAfter reviewing this project and its dependencies, run extension-kit check --trust-project`
}

const text = (answer: Answer): string => {
  const found = [...answer.problems.map((entry) => ["error", entry] as const),
    ...answer.warnings.map((entry) => ["warning", entry] as const)]
  const lines = found.map(([kind, { code, at, message, fix }]) => `${kind} ${code} ${at}: ${message}\n  ${fix}`)
  const cut = answer.complete ? [] : ["more was found than is shown"]
  return [...lines, ...cut, answer.ok ? "ok" : "failed"].join("\n")
}

const listing = (described: readonly Described[]): string => described.map(({ example, ...entry }) => {
  const { id, kind, package: from, export: name, ...data } = entry
  const facts = Object.entries(data).map(([key, value]) => `  ${key}: ${JSON.stringify(value)}`)
  return [`${kind} ${id} (${from}#${name})`, ...facts, ...example.split("\n").map((line) => `    ${line}`), ""].join("\n")
}).join("\n")

const used = ({ name, version, replaced, file, next }: UseAnswer): string => [
  ...(name === undefined ? [] : [`${name}: ${version}`]),
  ...(replaced === undefined ? [] : [`replaced ${replaced.from} with ${replaced.to}`]),
  ...(file === undefined ? [] : [`wrote ${file}`]),
  ...(next === undefined ? [] : [`Next: ${next}`]),
].map((line) => `\n${line}`).join("")

const isKind = (kind: string | undefined): kind is DescribedKind | undefined =>
  kind === undefined || (describedKinds as readonly string[]).includes(kind)

const run = async (): Promise<number> => {
  const { values, positionals } = parseArgs({ options, allowPositionals: true })
  const [command, folder = "."] = positionals
  const { id, place, universal, out = ".", json = false, kind, find, "trust-project": trustProject } = values
  const controller = new AbortController()
  if (["check", "pack", "describe", "try"].includes(command ?? "")) {
    nodeProcess.once("SIGINT", () => controller.abort())
    nodeProcess.once("SIGTERM", () => controller.abort())
  }
  const { signal } = controller
  const [, ...named] = positionals
  let answer: Answer
  let after = ""
  if (command === "create" && id !== undefined && positionals.length === 2) {
    answer = await createPlugin({ folder, id, place, universal })
    after = answer.ok ? `\n${next(folder, place)}` : ""
  } else if (command === "check") {
    answer = await checkPlugin({ folder, trustProject, signal, against: values.against })
  } else if (command === "pack") {
    answer = await packPlugin({ folder, out, trustProject, signal })
  } else if (command === "try" && positionals.length <= 2) {
    answer = await tryPlugin({ folder, plan: values.plan, with: values.with, trustProject, signal })
    // A trial has one bounded JSON protocol for both people and agents.
    stdout.write(`${JSON.stringify(answer)}\n`)
    return answer.ok ? 0 : 1
  } else if (command === "describe" && isKind(kind)) {
    const described = await describePackages({ folder: values.folder ?? ".", packages: named, kind, find, trustProject, signal })
    if (!json) after = `\n${listing(described.described)}`
    answer = described
  } else if (command === "use" && positionals.length === 2) {
    const declared = await useContract({ folder: values.folder ?? ".", target: folder, trustProject, signal })
    after = used(declared)
    answer = declared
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
