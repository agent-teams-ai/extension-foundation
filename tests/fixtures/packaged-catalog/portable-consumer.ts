import {
  assertCatalogCandidateCaptures, CatalogRefusal, createCatalogRouter, parseCatalogSnapshot, resolveCatalogCandidates, selectCatalogRelease,
  type CatalogFacts, type CatalogRoutes,
} from "@extension-foundation/catalog";

const source = { authorityId: "authority.team", metadataUrl: "https://catalog.example/metadata",
  targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64) };
const routes: CatalogRoutes = { sources: [source], exact: [], namespaces: [
  { namespacePath: ["namespace.tools"], authorityId: source.authorityId },
] };
const router = createCatalogRouter(routes);
const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"], releaseVersion: "1.0.0" };
const content = '{"authorityId":"authority.team","createdAt":"2026-12-01T00:00:00.000Z","expiresAt":"2026-12-31T00:00:00.000Z","releases":[{"digest":"sha256:' + "a".repeat(64) + '","extensionId":"extension.review","namespacePath":["namespace.tools"],"publisherId":"publisher/fixture","releaseVersion":"1.0.0","repository":"registry.example/plugins/review","status":"active"}],"schemaVersion":2,"version":1,"window":{"complete":true,"id":"window.portable","plugins":[{"extensionId":"extension.review","namespacePath":["namespace.tools"]}],"target":"node/fixture"}}';
const bytes = Uint8Array.from(content, character => character.charCodeAt(0));
const digest = "sha256:" + "2".repeat(64);

export async function observe() {
  let calls = 0;
  const reader = async (): Promise<CatalogFacts> => {
    calls++;
    return parseCatalogSnapshot(bytes, source.authorityId, digest, undefined, new Date("2026-12-11T00:00:00.000Z"));
  };
  const selected = await resolveCatalogCandidates(router, { ...query, target: "node/fixture" }, reader);
  const release = selectCatalogRelease(selected.facts, query);
  // Inert TEST identity facts exercise the portable comparison, not artifact verification.
  assertCatalogCandidateCaptures(selected, [{ artifact: { publisher: "publisher/fixture",
    repository: "registry.example/plugins/review", digest: "sha256:" + "a".repeat(64), target: "node/fixture", scope: "space/fixture" },
  release: { publisher: "publisher/fixture", id: "extension.review", version: "1.0.0", digest: "sha256:" + "a".repeat(64), target: "node/fixture" } }], "space/fixture");
  // @ts-expect-error Discovery facts never contain a Host permission grant.
  if (false) release.grant;
  let rejected = "";
  try {
    parseCatalogSnapshot(bytes, source.authorityId, digest, selected.facts.checkpoint, new Date("2026-12-31T00:00:00.000Z"));
  } catch (error) {
    if (!(error instanceof CatalogRefusal)) throw error;
    rejected = error.reason;
  }
  return { authority: selected.source.authorityId, artifact: release.repository + "@" + release.digest,
    calls, expired: rejected, frozen: Object.isFrozen(release.namespacePath), window: selected.window.id, eligible: selected.eligible.length };
}
