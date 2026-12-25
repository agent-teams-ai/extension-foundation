import type { Manifest } from "../manifest/index.ts"
import { sorted } from "./problems.ts"

/** One reference to a name of some plugin, a platform or the application. */
export interface Link { readonly id: string; readonly optional: boolean; readonly contribution?: string }

export interface Installed { readonly plugin: string; readonly version: string }

/** The first two segments of a full ID: the plugin that owns a name, if a plugin does. */
const ownerOf = (id: string): string => id.split("/").slice(0, 2).join("/")

/** One entry for each foreign plugin that is referred to; other names belong to the platform or the application. */
export const requiresOf = (self: string, installed: readonly Installed[], links: readonly Link[]): Manifest["requires"] => {
  const versions = new Map(installed.filter(({ plugin }) => plugin !== self).map(({ plugin, version }) => [plugin, version]))
  return sorted(links.map((link) => ownerOf(link.id))).flatMap((plugin) => {
    const version = versions.get(plugin)
    if (version === undefined) return []
    const own = links.filter((link) => ownerOf(link.id) === plugin)
    const contributions = sorted(own.flatMap((link) => (link.contribution === undefined ? [] : [link.contribution])))
    return [{ plugin, range: `>=${version}`, contributions, optional: own.every((link) => link.optional) }]
  })
}
