import type { CatalogRouter } from "./authority.ts";
import { CatalogRefusal, isReleaseVersion, type CatalogFacts, type CatalogReleaseQuery, type CatalogSourceDescriptor } from "./contracts.ts";
import { selectCatalogRelease } from "./snapshot.ts";

export async function resolveCatalogRelease(
  router: CatalogRouter, query: CatalogReleaseQuery,
  reader: (source: CatalogSourceDescriptor) => Promise<CatalogFacts>,
) {
  if (!isReleaseVersion(query.releaseVersion)) throw new CatalogRefusal("invalid-route");
  const captured = Object.freeze({ extensionId: query.extensionId, namespacePath: Object.freeze([...query.namespacePath]),
    releaseVersion: query.releaseVersion });
  const selected = router.select(captured);
  const facts = await reader(selected); // Exactly one selected authority; no retry list.
  if (facts.snapshot.authorityId !== selected.authorityId) throw new CatalogRefusal("wrong-authority");
  return Object.freeze({ source: selected, facts, release: selectCatalogRelease(facts, captured) });
}
