import type { AnyOp, Need } from "./capabilities.ts";
import { contribution } from "./contributions.ts";
import type { Options } from "./contributions.ts";
import { described, idOf, isDescribed, toUse, usesOf } from "./descriptors.ts";
import type { Load, DescribedContribution, Plugin } from "./descriptors.ts";
import type { FitsRun, Uses } from "./places.ts";
import type { Settings } from "./settings.ts";
import type { State } from "./state.ts";
// --- platform place for commands of the palette or a chat
export const commands: { add<O extends AnyOp>(id: string, o: { title: string; run: O; uses?: { "remove uses: run is the declared need": never }; suggestKey?: string }): DescribedContribution } = Object.freeze({
  add: (name: string, { title, run, suggestKey }: { title: string; run: unknown; suggestKey?: string }) =>
    contribution({ action: "add", target: "host/commands", name, fields: { title, run: idOf(run), suggestKey }, uses: [toUse(run)] }),
})
// --- platform place for background work
export const schedule: { add<C, N extends Need = never>(id: string, o: Uses<N> & FitsRun<N, C> & { every: `${number}${"m" | "h" | "d"}`; run: Load<{ readonly run: (ctx: C) => Promise<void> }> }): DescribedContribution } = Object.freeze({
  add: (name: string, { every, uses, run }: Options) =>
    contribution({ action: "add", target: "host/schedule", name, fields: { every }, uses: usesOf(uses), load: run }),
})
export interface Logic<P = unknown> { readonly logic: true; readonly parts: P }
export const defineLogic: <const P extends Record<string, State<any, any> | { readonly op: string }>>(parts: P) => Logic<P> = (parts) => described({ kind: "logic", logic: true, parts: Object.freeze({ ...parts }) })
const assertContributions = (plugin: string, contributions: readonly unknown[]): void => {
  const names = new Set<unknown>()
  for (const [index, entry] of contributions.entries()) {
    const name: unknown = typeof entry === "object" && entry !== null && "name" in entry ? entry.name : undefined
    const label = typeof name === "string" ? `"${name}"` : `#${index}`
    if (!isDescribed(entry) || entry.kind !== "contribution") {
      throw new TypeError(`plugin "${plugin}": contribution ${label} is not described`)
    }
    if (names.has(name)) {
      throw new TypeError(`plugin "${plugin}": contribution ${label} is repeated`)
    }
    names.add(name)
  }
}
export const definePlugin: (o: { id: `${string}/${string}`; logic?: Logic; settings?: Settings<any>; contributes: readonly DescribedContribution[] }) => Plugin = ({ id, logic, settings, contributes }) => {
  assertContributions(id, contributes)
  return described({
    kind: "plugin", id, contributes: Object.freeze([...contributes]),
    ...(logic === undefined ? {} : { logic }),
    ...(settings === undefined ? {} : { settings }),
  })
}
