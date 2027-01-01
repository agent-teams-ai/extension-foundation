import { borrowedInstallationOwner } from "../application/records/installation-owner.ts"
import { settleRejectedCleanup } from "../application/use-cases/settle-rejected-cleanup.ts"
import { boundedAdmission } from "../application/records/selection-admission.ts"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { freshIdentity, selectionPayload } from "../adapters/identity.ts"
import { withArchiveData } from "../application/records/archive-data.ts"
import { claimStage } from "../application/use-cases/claim-stage.ts"
import { makeCustody } from "../application/records/custody.ts"
import { makeArchive } from "./archive.ts"
import { completeWithDebt } from "../application/use-cases/complete-with-debt.ts"
import { resumeSelection } from "../application/use-cases/resume-selection.ts"
import { observeSelection } from "../application/records/selection.ts"
import { reserveWithArchive } from "../application/use-cases/reserve-with-archive.ts"
import { pendingSelections } from "../application/use-cases/pending-selections.ts"
import { selectionOutcome } from "../application/use-cases/selection-outcome.ts"
import { SelectionBlocked } from "../contracts/errors.ts"
import { createWithCustody } from "./installation-create.ts"
import { getInstallation } from "../application/use-cases/get-installation.ts"
import { listInstallations } from "../application/use-cases/list-installations.ts"
import { readChoices } from "../application/use-cases/read-choices.ts"
import { readManifest } from "../application/use-cases/read-manifest.ts"
import { removeInstallation } from "../application/use-cases/remove-installation.ts"
import { saveChoices } from "../application/use-cases/save-choices.ts"
import { saveInstallation } from "../application/use-cases/save-installation.ts"
import type { Installations } from "../contracts/installations.ts"
import { failures } from "./failures.ts"
import type { InstallationsPorts } from "./installations.contracts.ts"
import { installationsDeclaration } from "./installations.declaration.ts"
export const installationsModule = implement<InstallationsPorts>()(installationsDeclaration, ({ storage }) =>
  Effect.gen(function* () {
    const owner = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: storage.installationSlots.claim, catch: failures.storage }),
      value => Effect.promise(() => storage.installationSlots.release(value)),
    )
    const records = { storage, failures, owner, fresh: freshIdentity, payload: selectionPayload,
      blocked: (reason: "pending" | "capacity", operations: readonly string[]) => new SelectionBlocked({ reason, operations }),
    }
    const custody = yield* makeCustody(failures, (key, input) => claimStage(records, key, input).pipe(
      Effect.catchTag("RevisionChanged", () => Effect.fail(failures.storage({ code: "stage-already-claimed", target: key.plugin }))),
    ), (key, _set, digest) => readManifest(records, key.area, digest).pipe(
      Effect.asVoid, Effect.catchTag("NotFound", () => Effect.fail(failures.storage({ code: "manifest-unavailable", target: digest }))),
    ), settleRejectedCleanup(records))
    const reserve = reserveWithArchive(records, custody)
    const complete = completeWithDebt(records, custody)
    const installations: Installations = Object.freeze({
      pending: area => pendingSelections(records, area),
      observe: (key) => observeSelection(records, key),
      reserve: (slot, pending) => custody.change(slot.key, reserve(slot, pending)),
      reserveAdmitted: (slot, pending, admit) => custody.change(slot.key, reserve(slot, pending, boundedAdmission(failures, admit))),
      resume: (slot) => custody.change(slot.key, resumeSelection(records, slot)),
      complete: (slot, result) => custody.change(slot.key, complete(slot, result)),
      completeAdmitted: (slot, result, admit) => custody.change(slot.key, complete(slot, result, boundedAdmission(failures, admit))),
      outcome: (key, operation) => selectionOutcome(records, key, operation),
      get: (key) => getInstallation(records, key),
      list: (area) => listInstallations(records, area),
      manifest: (area, digest) => readManifest(records, area, digest),
      create: (value, manifest) => createWithCustody(records, custody, { value, manifest }),
      save: (value) => custody.change(value.key, value.enabled ? withArchiveData(records, value.key, saveInstallation(records, value)) : saveInstallation(records, value)),
      remove: (key, revision) => custody.change(key, removeInstallation({ ...records, custody }, key, revision)),
      choices: (area) => readChoices(records, area),
      saveChoices: (area, value) => saveChoices(records, area, value),
    } satisfies Installations)
    return {
      instance: installations,
      capabilities: {
        "extension-foundation/host/installations": installations,
        "extension-foundation/host/archive": makeArchive(records, custody),
        "extension-foundation/host/installation-custody": custody,
        "extension-foundation/host/installation-session": {
          exclusiveOwner: borrowedInstallationOwner(storage, owner, failures),
        },
      },
    }
  }),
)
