import type { Static, TSchema } from "typebox";
import type { ObjectRef, Field, Need } from "./capabilities.ts";
import { contribution } from "./contributions.ts";
import type { Options } from "./contributions.ts";
import { described, frozenCopy, usesOf } from "./descriptors.ts";
import type { Load, DescribedContribution } from "./descriptors.ts";
import type { FitsRun, Uses } from "./places.ts";
// --- events: they only inform
export type Emitted<D> = { readonly id: string; readonly data: Readonly<D> }
export interface Event<D> { readonly data?: D
  observe<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ readonly run: (event: Emitted<D>, ctx: C) => Promise<void> }> } & FitsRun<N, C>): DescribedContribution }
export const defineEvent: <I extends TSchema, const Obj extends Field<Static<I>> = never>(id: `${string}/${string}`, o: { data: I; object?: ObjectRef<Obj>; renamedFrom?: readonly `${string}/${string}`[] }) => Event<Static<I>> = (id, { data, object, renamedFrom }) => {
  const source: object = {
    kind: "event", id, data, ...(object === undefined ? {} : { object }), ...(renamedFrom === undefined ? {} : { renamedFrom: frozenCopy(renamedFrom) }),
    observe: (name: string, { uses, run }: Options) => contribution({ action: "observe", target: id, name, uses: usesOf(uses), refs: [source], load: run }),
  }
  return described(source)
}
export interface Host { emit<D>(event: Event<D>, data: NoInfer<D>, o: { eventId: string; subject: string }): Promise<void> }
