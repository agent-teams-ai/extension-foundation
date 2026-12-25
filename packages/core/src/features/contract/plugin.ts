import type { AnyOp, Need } from "./capabilities.ts";
import type { Load, Desc } from "./descriptors.ts";
import type { FitsRun, Uses } from "./places.ts";
import type { Settings } from "./settings.ts";
import type { State } from "./state.ts";
// --- platform place for commands of the palette or a chat
export declare const commands: { add<O extends AnyOp>(id: string, o: { title: string; run: O; uses?: { "remove uses: run is the declared need": never }; suggestKey?: string }): Desc }
// --- platform place for background work
export declare const schedule: { add<C, N extends Need = never>(id: string, o: Uses<N> & FitsRun<N, C> & { every: `${number}${"m" | "h" | "d"}`; run: Load<{ run(ctx: C): Promise<void> }> }): Desc }
export interface Logic<P = unknown> { readonly logic: true; readonly parts: P }
export declare const defineLogic: <const P extends Record<string, State<any, any> | { readonly op: string }>>(parts: P) => Logic<P>
export interface Plugin { readonly kind: "plugin"; readonly id: `${string}/${string}`; readonly logic?: Logic; readonly contributes: readonly Desc[] }
export declare const definePlugin: (o: { id: `${string}/${string}`; logic?: Logic; settings?: Settings<any>; contributes: readonly Desc[] }) => Plugin
