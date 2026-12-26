import { mkdir, mkdtemp, readdir, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { isExportName, isPluginId, isSegment } from "@extension-foundation/core"
import type { Problem } from "@extension-foundation/core"
import { answerOf, problem } from "./answer.ts"
import type { Answer } from "./answer.ts"
import { pluginFiles } from "./templates.ts"
import type { Written } from "./templates.ts"

export interface CreateInput {
  readonly folder: string
  readonly id: string
  /** `<package>#<export>` of a place of another plugin or of the application. */
  readonly place?: string | undefined
  readonly universal?: boolean | undefined
}

const idProblem = (id: string): Problem | undefined => {
  if (isPluginId(id)) return undefined
  const [owner, name, ...rest] = id.split("/")
  const reserved = owner === "host" && name !== undefined && isSegment(name) && rest.length === 0
  return problem(reserved ? "reserved-name" : "bad-shape", "--id", `"${id}" is not a plugin ID`,
    "use <owner>/<name> in small letters, digits and -, with an owner other than host")
}

export const isPackageName = (name: string): boolean => /^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/u.test(name)

const placeOf = (place: string): Written["place"] | Problem => {
  const [name = "", exported = "", ...rest] = place.split("#")
  if (rest.length === 0 && isPackageName(name) && isExportName(exported)) {
    return { package: name, name: exported }
  }
  return problem("bad-shape", "--place", `"${place}" does not name an export of a package`, "use <package>#<export>")
}

const entriesOf = (folder: string): Promise<readonly string[] | undefined> =>
  readdir(folder).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined
    throw error
  })

/**
 * Written beside the folder and renamed, so that there is never half a plugin. A folder that exists is filled
 * and not replaced: it may be the current one.
 */
const writeAll = async (folder: string, files: ReadonlyMap<string, string>, existed: boolean): Promise<void> => {
  await mkdir(dirname(folder), { recursive: true })
  const temporary = await mkdtemp(join(dirname(folder), ".kit-create-"))
  try {
    for (const [path, text] of files) {
      await mkdir(dirname(join(temporary, path)), { recursive: true })
      await writeFile(join(temporary, path), text)
    }
    if (!existed) await rename(temporary, folder)
    else for (const name of await readdir(temporary)) await rename(join(temporary, name), join(folder, name))
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

export async function createPlugin(input: CreateInput): Promise<Answer> {
  const folder = resolve(input.folder)
  const place = input.place === undefined ? undefined : placeOf(input.place)
  const wrong = [idProblem(input.id), place !== undefined && "code" in place ? place : undefined]
    .filter((found) => found !== undefined)
  if (wrong.length > 0 || (place !== undefined && "code" in place)) return answerOf(wrong)
  const entries = await entriesOf(folder)
  if (entries !== undefined && entries.length > 0) {
    return answerOf([problem("folder-not-empty", folder, "the folder is not empty", "name a new or an empty folder")])
  }
  const files = await pluginFiles({ id: input.id, universal: input.universal ?? false, place })
  await writeAll(folder, files, entries !== undefined)
  return answerOf([])
}
