import type { ArtifactPlanner } from "@extension-foundation/artifact-planner";

export type PlannerApi = Pick<typeof import("@extension-foundation/artifact-planner"),
  "createArtifactPlanner" | "artifactPlannerPolicy" | "readReleaseManifest">;
export interface ObservedPlanner {
  readonly planner: ArtifactPlanner;
  readonly calls: () => number;
  readonly memoryBytes: () => number;
}

/**
 * Observe actual native WASM calls in an isolated qualification realm. The
 * wrapper forwards unchanged arguments and results to the archive's instance;
 * no alternate solver, rank API, production hook or fabricated result exists.
 */
export async function observePlanner(api: PlannerApi, bytes: Uint8Array<ArrayBuffer>,
  onEnter: () => void = () => {}, onReturn: () => void = () => {}): Promise<ObservedPlanner> {
  const original = WebAssembly.instantiate;
  let calls = 0;
  let memory: WebAssembly.Memory | undefined;
  Object.defineProperty(WebAssembly, "instantiate", { configurable: true, writable: true,
    value: async (module: WebAssembly.Module) => {
      const instance = await original(module);
      const originalExports = instance.exports;
      const candidate = originalExports["memory"];
      if (!(candidate instanceof WebAssembly.Memory)) throw new Error("observed-wasm-memory-missing");
      memory = candidate;
      const observedExports = Object.fromEntries(Object.entries(originalExports).map(([name, value]) => {
        if (name !== "solve_json") return [name, value];
        if (typeof value !== "function") throw new Error("observed-wasm-entry-missing");
        return [name, (...args: readonly unknown[]) => {
          calls += 1; onEnter();
          const result: unknown = Reflect.apply(value, undefined, args);
          onReturn(); return result;
        }];
      }));
      return new Proxy(instance, { get: (target, property) => property === "exports"
        ? observedExports : Reflect.get(target, property, target) });
    } });
  try {
    const planner = await api.createArtifactPlanner(bytes);
    return { planner, calls: () => calls, memoryBytes: () => {
      if (memory === undefined) throw new Error("planner-did-not-instantiate-real-wasm");
      return memory.buffer.byteLength;
    } };
  } finally {
    Object.defineProperty(WebAssembly, "instantiate", { value: original, configurable: true, writable: true });
  }
}
