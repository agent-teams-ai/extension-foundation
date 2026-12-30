import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { newRef } from "../adapters/new-ref.ts"
import { inInstallation } from "../application/records/lifetime.ts"
import { frozen } from "../domain/values.ts"
import { discardRejectedReuse } from "../application/use-cases/discard-reuse.ts"
import { reuseSettings } from "../application/use-cases/reuse.ts"
import { readSettings } from "../application/use-cases/read.ts"
import { removeSettings } from "../application/use-cases/remove.ts"
import { reviewSettings } from "../application/use-cases/review.ts"
import { saveSettings } from "../application/use-cases/save.ts"
import { readSecret } from "../application/use-cases/secret.ts"
import type { PluginSettings } from "../contracts/settings.ts"
import { installationChanged, publishReview, saveAdmittedSettings, saveReviewedSettings, shownOrigins } from "./review-mapping.ts"
import { failures } from "./failures.ts"
import type { SettingsPorts } from "./settings.contracts.ts"
import { settingsDeclaration } from "./settings.declaration.ts"

export const settingsModule = implement<SettingsPorts>()(settingsDeclaration, (dependencies) =>
  Effect.sync(() => {
    const { storage, installations, custody, archive, "secret-store": secrets } = dependencies
    const sources = { archive, storage, installations, custody, secrets, failures, newRef, active: new Set<string>() }
    const settings: PluginSettings = Object.freeze({
      discardReuse: (witness) => discardRejectedReuse(sources, { key: witness.key, operation: witness.target.attemptId,
        installation: witness.target.installationId, digest: witness.target.digest, current: witness.check }),
      reuse: (key, request, authorize) => custody.change({ area: key.area, plugin: key.plugin }, reuseSettings(sources,
        { area: key.area, plugin: key.plugin }, { operation: request.operation, target: request.installationId,
          source: { id: request.archiveInstallationId, revision: request.archiveRevision } },
        (facts) => authorize(frozen({ operation: facts.binding.operation, choice: facts.binding.choice, installationId: facts.target,
          archive: { installationId: facts.source.id, revision: facts.source.revision, digest: facts.source.digest, data: facts.source.data } })))),
      saveAdmitted: (key, subject, write, authorize) => inInstallation(sources, key, (scoped) =>
        Effect.suspend(() => installationChanged(write, scoped)
          ? Effect.fail(failures.value(key.plugin, ["installation changed"])) : saveAdmittedSettings(sources, { key: scoped, subject }, { write, authorize }))),
      review: (key, subject, owner) => inInstallation(sources, key, (scoped) => reviewSettings(sources, { key: scoped, subject }, owner).pipe(Effect.map(publishReview))),
      saveReviewed: (key, subject, edit) => inInstallation(sources, key, (scoped) => saveReviewedSettings(sources, { key: scoped, subject }, edit)),
      read: (key, subject) => inInstallation(sources, key, (scoped) => readSettings(sources, scoped, subject)),
      save: (key, subject, values, shown = {}) => inInstallation(sources, key, (scoped) => saveSettings(sources, { key: scoped, subject }, values, shownOrigins(shown))),
      secret: (key, subject, name) => custody.share(key, Effect.gen(function* () {
        const found = yield* installations.get(key)
        if (found === undefined || found.pending?.binding.action === "remove" || (key.installationId !== undefined && key.installationId !== found.installationId)) {return}
        return yield* readSecret(sources, { ...key, installationId: found.installationId }, subject, name)
      })),
      removeAll: (key, what) => custody.change(key, Effect.gen(function* () {
        const found = yield* installations.get(key)
        if (found !== undefined) {yield* removeSettings(sources, { ...key, installationId: found.installationId }, what)}
      })),
      retire: (key, request) => custody.change(key, Effect.gen(function* () {
        const current = yield* installations.get(key)
        yield* removeSettings(sources, { ...key, installationId: request.installationId }, request.what,
          request.what === "all" && current?.installationId !== request.installationId)
      })),
    } satisfies PluginSettings)
    return { instance: settings, capabilities: { "extension-foundation/host/settings": settings } }
  }),
)
