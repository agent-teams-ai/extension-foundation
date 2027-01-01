import type { CleanupTarget, PluginKey } from "../ports/installation.ts"

/** Read every caller fact once before admission; the canonical owner also uses this immutable shape. */
export const cleanupRequest = (key: PluginKey, target: CleanupTarget) => Object.freeze({
  key: Object.freeze({ area: key.area, plugin: key.plugin }),
  target: Object.freeze({ attemptId: target.attemptId, installationId: target.installationId, data: target.data, digest: target.digest }),
})
