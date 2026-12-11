import type { CatalogRouter } from "./authority.ts";
import { CatalogRefusal, type CatalogFacts, type CatalogQuery, type CatalogSourceDescriptor } from "./contracts.ts";
import { selectCatalogRelease } from "./snapshot.ts";

export async function resolveCatalogRelease(
  router: CatalogRouter, query: CatalogQuery,
  reader: (source: CatalogSourceDescriptor) => Promise<CatalogFacts>,
) {
  const captured = Object.freeze({ extensionId: query.extensionId, namespacePath: Object.freeze([...query.namespacePath]) });
  const selected = router.select(captured);
  const facts = await reader(selected); // Exactly one selected authority; no retry list.
  if (facts.snapshot.authorityId !== selected.authorityId) throw new CatalogRefusal("wrong-authority");
  return Object.freeze({ source: selected, facts, release: selectCatalogRelease(facts, captured) });
}
