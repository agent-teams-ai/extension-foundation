import type { Release } from "./model.ts";

const lexical = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

/**
 * The releases linked to a changed plugin by required or optional dependencies, in either direction.
 * A plan over this chain must narrow `plugins`, `roots`, `peerBindings` and the `prior` lock to the same
 * IDs, otherwise locked plugins outside the chain are reported as removed.
 */
export function affectedChain(releases: readonly Release[], changed: readonly string[]): readonly Release[] {
  const neighbours = new Map<string, Set<string>>(releases.map(release => [release.id, new Set<string>()]));
  for (const release of releases) {
    for (const { id } of [...release.requires, ...release.optional]) {
      neighbours.get(release.id)?.add(id);
      neighbours.get(id)?.add(release.id);
    }
  }
  const affected = new Set<string>();
  const pending = changed.filter(id => neighbours.has(id));
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (affected.has(id)) { continue; }
    affected.add(id);
    pending.push(...[...neighbours.get(id) ?? []].filter(next => neighbours.has(next)));
  }
  return releases.filter(release => affected.has(release.id))
    .toSorted((a, b) => lexical(a.id, b.id) || lexical(a.version, b.version) || lexical(a.digest, b.digest));
}
