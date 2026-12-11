import { createEngine } from "./engine.ts";
import { plan } from "./planner.ts";
import type { PlannerInput, PlanResult } from "./model.ts";

/** Inert metadata planning. The caller separately owns authentication and execution. */
export interface ArtifactPlanner {
  readonly plan: (input: PlannerInput) => PlanResult;
}

/**
 * Supply unchanged ./solver.wasm bytes from this same admitted package/version.
 * This argument lets the Host own asset transport; arbitrary WASM is outside
 * the profile and has no promised compilation/start/call or termination bound.
 * Importing the package does not compile WASM, read an asset, fetch metadata,
 * or start a Worker. The caller owns the Worker when physical stop is needed.
 */
export async function createArtifactPlanner(bytes: Uint8Array<ArrayBuffer>): Promise<ArtifactPlanner> {
  const engine = await createEngine(bytes);
  return Object.freeze({ plan: (input: PlannerInput) => plan(input, engine) });
}
