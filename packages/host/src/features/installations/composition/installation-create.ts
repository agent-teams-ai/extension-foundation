import { Effect } from "effect"
import type { Manifest } from "@extension-foundation/core"
import type { NewInstallation } from "../contracts/installations.ts"
import type { InstallationCustody } from "../application/ports/custody.ts"
import type { SelectionRecords } from "../application/records/selection.ts"
import { recordKey } from "../domain/record-key.ts"
import { withArchiveData } from "../application/records/archive-data.ts"
import { createInstallation } from "../application/use-cases/create-installation.ts"

/** Capture the checked request before choosing any key or area permit. No input getter survives the queue. */
export const createWithCustody = (records: SelectionRecords, custody: InstallationCustody, input: { readonly value: NewInstallation; readonly manifest: Manifest }) =>
  Effect.flatMap(Effect.try({
    try: () => {
      const { key, version, digest, source, enabled, runsAs } = input.value
      const snapshot = structuredClone({ key, version, digest, source, enabled, runsAs })
      recordKey(snapshot.key.area, snapshot.key.plugin)
      return Object.freeze({ ...snapshot, key: Object.freeze(snapshot.key), runsAs: Object.freeze(snapshot.runsAs) })
    }, catch: records.failures.storage,
  }), captured => custody.change(captured.key, withArchiveData(records, captured.key,
    custody.manifests(captured.key.area, createInstallation(records, captured, input.manifest)),
  )))
