import type { Installation } from "../contracts/installations.ts"

/** One complete test shape. Callers select the identities relevant to their scenario. */
export const installationOf = (partial: Partial<Installation> = {}): Installation => ({
  key: { area: "team", plugin: "acme/notes" }, revision: 1,
  version: "1.0.0", digest: "sha256:acme/notes", source: "test", enabled: true,
  runsAs: { kind: "person", id: "ann" }, installationId: "installation:test", generation: 1,
  domainId: "domain:test", generationSequence: 0, generationId: "generation:test", headRevision: "head:test", basis: "basis:test", data: "data:test",
  ...partial,
})
