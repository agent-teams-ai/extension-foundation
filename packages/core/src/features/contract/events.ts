import type { Static, TSchema } from "typebox";
import type { ObjectRef, Field, Need } from "./capabilities.ts";
import type { Load, Desc } from "./descriptors.ts";
import type { FitsRun, Uses } from "./places.ts";
// --- events: they only inform
export type Emitted<D> = { readonly id: string; readonly data: Readonly<D> }
export interface Event<D> { readonly data?: D
  observe<C, N extends Need = never>(id: string, o: Uses<N> & { run: Load<{ run(event: Emitted<D>, ctx: C): Promise<void> }> } & FitsRun<N, C>): Desc }
export declare const defineEvent: <I extends TSchema, const Obj extends Field<Static<I>> = never>(id: `${string}/${string}`, o: { data: I; object?: ObjectRef<Obj> }) => Event<Static<I>>
export interface Host { emit<D>(event: Event<D>, data: NoInfer<D>, o: { eventId: string; subject: string }): Promise<void> }
