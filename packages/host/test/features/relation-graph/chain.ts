import { readFileSync } from "node:fs"
import type { Manifest } from "@extension-foundation/core"
import { manifestSchema } from "@extension-foundation/core"
import { Value } from "typebox/value"

const isManifest = (value: unknown): value is Manifest => Value.Check(manifestSchema, value)

const read = (name: string): Manifest => {
  const url = new URL(`../../../../core/test/features/manifest/${name}.manifest.json`, import.meta.url)
  const value: unknown = JSON.parse(readFileSync(url, "utf8"))
  if (!isManifest(value)) {
    throw new Error(`${name} is not a manifest`)
  }
  return value
}

export const projects = read("projects")
export const history = read("history")
export const rules = read("rules")

export const chainChoices = {
  revision: 1,
  picked: {
    "acme/projects/create-task": "carol/rules/local",
    "acme/projects/create-task#handle": "acme/projects/main",
  },
  order: {},
}
