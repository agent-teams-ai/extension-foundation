import type { Manifest } from "@extension-foundation/core";
import type { Release, Requirement } from "./model.ts";

/** The planner input of one plugin. The digest is that of the plugin package. */
export function releaseFrom(manifest: Manifest, digest: string): Release {
  const requirements = (optional: boolean): readonly Requirement[] => manifest.requires
    .filter(entry => entry.optional === optional).map(entry => ({ id: entry.plugin, range: entry.range }));
  return { publisher: manifest.publisher ?? "local", id: manifest.id, version: manifest.version, target: "any", digest,
    requires: requirements(false), optional: requirements(true), host: [], peers: [], provides: [],
    pointOffers: [], pointRequirements: [], permissions: manifest.needs.map(need => need.id).toSorted() };
}
