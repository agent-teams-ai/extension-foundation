import {
  CatalogRefusal, createCatalogRouter, parseCatalogSnapshot, resolveCatalogRelease,
  type CatalogFacts, type CatalogRoutes,
} from "@extension-foundation/catalog";

const source = { authorityId: "authority.team", metadataUrl: "https://catalog.example/metadata",
  targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64) };
const routes: CatalogRoutes = { sources: [source], exact: [], namespaces: [
  { namespacePath: ["namespace.tools"], authorityId: source.authorityId },
] };
const router = createCatalogRouter(routes);
const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"] };
const content = '{"authorityId":"authority.team","createdAt":"2026-12-01T00:00:00.000Z","expiresAt":"2026-12-31T00:00:00.000Z","releases":[{"digest":"sha256:' + "a".repeat(64) + '","extensionId":"extension.review","namespacePath":["namespace.tools"],"publisherId":"publisher/fixture","releaseVersion":"1.0.0","repository":"registry.example/plugins/review","status":"active"}],"schemaVersion":1,"version":1}';
const bytes = Uint8Array.from(content, character => character.charCodeAt(0));
const digest = "sha256:" + "2".repeat(64);

export async function observe() {
  let calls = 0;
  const reader = async (): Promise<CatalogFacts> => {
    calls++;
    return parseCatalogSnapshot(bytes, source.authorityId, digest, undefined, new Date("2026-12-11T00:00:00.000Z"));
  };
  const selected = await resolveCatalogRelease(router, query, reader);
  // @ts-expect-error Discovery facts never contain a Host permission grant.
  if (false) selected.release.grant;
  let rejected = "";
  try {
    parseCatalogSnapshot(bytes, source.authorityId, digest, selected.facts.checkpoint, new Date("2026-12-31T00:00:00.000Z"));
  } catch (error) {
    if (!(error instanceof CatalogRefusal)) throw error;
    rejected = error.reason;
  }
  return { authority: selected.source.authorityId, artifact: selected.release.repository + "@" + selected.release.digest,
    calls, expired: rejected, frozen: Object.isFrozen(selected.release.namespacePath) };
}
