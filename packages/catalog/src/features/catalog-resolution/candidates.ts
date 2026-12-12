import type { CatalogRouter } from "./authority.ts";
import {
  CatalogRefusal, isPublisherReference,
  type CatalogCandidateCapture, type CatalogCandidateExclusion, type CatalogCandidateQuery,
  type CatalogCandidates, type CatalogFacts, type CatalogRelease, type CatalogSourceDescriptor,
} from "./contracts.ts";

/** One signed finite universe from one selected authority; no artifact acquisition or fallback. */
export async function resolveCatalogCandidates(
  router: CatalogRouter, query: CatalogCandidateQuery,
  reader: (source: CatalogSourceDescriptor) => Promise<CatalogFacts>,
): Promise<CatalogCandidates> {
  const captured = Object.freeze({ extensionId: query.extensionId, namespacePath: Object.freeze([...query.namespacePath]),
    target: query.target });
  if (!isPublisherReference(captured.target)) throw new CatalogRefusal("invalid-route");
  const source = router.select(captured);
  const facts = await reader(source);
  if (facts.snapshot.authorityId !== source.authorityId) throw new CatalogRefusal("wrong-authority");
  const window = facts.snapshot.window;
  const anchor = window.plugins.find(plugin => plugin.extensionId === captured.extensionId);
  if (anchor === undefined) throw new CatalogRefusal("input-incomplete");
  if (anchor.namespacePath.length !== captured.namespacePath.length ||
      !anchor.namespacePath.every((id, index) => id === captured.namespacePath.at(index))) throw new CatalogRefusal("wrong-namespace");
  if (window.target !== captured.target) throw new CatalogRefusal("wrong-target");
  for (const covered of window.plugins) {
    // The exact anchor was already routed before the read and checked against coverage.
    if (covered.extensionId !== captured.extensionId && router.select(covered).authorityId !== source.authorityId) {
      throw new CatalogRefusal("wrong-authority");
    }
  }
  if (!window.complete) throw new CatalogRefusal("input-incomplete");
  const eligible: CatalogRelease[] = [];
  const excluded: CatalogCandidateExclusion[] = [];
  for (const release of facts.snapshot.releases) {
    if (release.status === "active" || release.status === "deprecated") eligible.push(release);
    else excluded.push(Object.freeze({ release, reason: release.status === "yanked" ? "release-yanked" :
      release.status === "quarantined" ? "release-quarantined" : "release-revoked" }));
  }
  return Object.freeze({ source, facts, window, eligible: Object.freeze(eligible), excluded: Object.freeze(excluded) });
}

/** Compares caller-supplied data only. The verifier, captured bytes and Host grants retain their owners. */
export function assertCatalogCandidateCaptures(
  candidates: CatalogCandidates, captures: readonly CatalogCandidateCapture[], expectedScope: string,
): void {
  if (!candidates.window.complete) throw new CatalogRefusal("input-incomplete");
  if (!isPublisherReference(expectedScope)) throw new CatalogRefusal("artifact-metadata-mismatch");
  const identity = (id: string, version: string): string => JSON.stringify([id, version]);
  const eligible = new Map(candidates.eligible.map(release => [identity(release.extensionId, release.releaseVersion), release]));
  const seen = new Set<string>();
  for (const capture of captures) {
    const { artifact, release } = capture;
    const key = identity(release.id, release.version);
    const descriptor = eligible.get(key);
    if (descriptor === undefined || seen.has(key) || artifact.publisher !== descriptor.publisherId ||
        artifact.repository !== descriptor.repository || artifact.digest !== descriptor.digest ||
        artifact.target !== candidates.window.target || artifact.scope !== expectedScope ||
        release.publisher !== descriptor.publisherId || release.digest !== descriptor.digest || release.target !== candidates.window.target) {
      throw new CatalogRefusal("artifact-metadata-mismatch");
    }
    seen.add(key);
  }
  if (seen.size !== eligible.size) throw new CatalogRefusal("input-incomplete");
}
