import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { createInstallation } from "../application/use-cases/create-installation.ts"
import { getInstallation } from "../application/use-cases/get-installation.ts"
import { listInstallations } from "../application/use-cases/list-installations.ts"
import { readChoices } from "../application/use-cases/read-choices.ts"
import { readManifest } from "../application/use-cases/read-manifest.ts"
import { removeInstallation } from "../application/use-cases/remove-installation.ts"
import { saveChoices } from "../application/use-cases/save-choices.ts"
import { saveInstallation } from "../application/use-cases/save-installation.ts"
import type { Installations } from "../contracts/installations.ts"
import { failures } from "./failures.ts"
import { InstallationsContract } from "./installations.contracts.ts"
import type { InstallationsPorts } from "./installations.contracts.ts"
import { installationsDeclaration } from "./installations.declaration.ts"

export const installationsModule = implement<InstallationsPorts>()(installationsDeclaration, ({ storage }) =>
  Effect.sync(() => {
    const records = { storage, failures }
    const installations: Installations = Object.freeze({
      get: (key) => getInstallation(records, key),
      list: (area) => listInstallations(records, area),
      manifest: (area, digest) => readManifest(records, area, digest),
      create: (value, manifest) => createInstallation(records, value, manifest),
      save: (value) => saveInstallation(records, value),
      remove: (key, revision) => removeInstallation(records, key, revision),
      choices: (area) => readChoices(records, area),
      saveChoices: (area, value) => saveChoices(records, area, value),
    } satisfies Installations)
    return {
      instance: installations,
      capabilities: { [InstallationsContract.id]: installations },
    }
  }),
)
