/** Private ABI adapter; callers never receive upstream solver internals. */
export interface RankRequirement { readonly package: string; readonly ranks: readonly number[] }
export interface RankCandidate { readonly rank: number; readonly dependencies: readonly RankRequirement[] }
export interface RankPackage { readonly name: string; readonly candidates: readonly RankCandidate[] }
export interface EngineInput {
  readonly packages: readonly RankPackage[];
  readonly roots: readonly RankRequirement[];
  readonly max_turns: number;
  readonly max_diagnostics: number;
}
export interface EngineDiagnostic {
  readonly kind: string;
  readonly package: string;
  readonly ranks: readonly number[];
  readonly dependency?: string;
  readonly allowed?: readonly number[];
  readonly reason?: string;
}
export type EngineResult =
  | { readonly status: "solved"; readonly selected: Readonly<Record<string, number>>; readonly turns: number }
  | { readonly status: "unsatisfiable"; readonly diagnostics: readonly EngineDiagnostic[]; readonly turns: number }
  | { readonly status: "budget-exhausted"; readonly budget: string; readonly turns: number };
export interface Engine {
  readonly solve: (input: EngineInput) => EngineResult;
  readonly memoryBytes: () => number;
  readonly calls: () => number;
}

export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) { throw new Error("invalid-engine-object"); }
  return value as Record<string, unknown>;
}
function numbers(value: unknown): readonly number[] {
  if (!Array.isArray(value) || !value.every((item: unknown) => typeof item === "number" && Number.isSafeInteger(item))) {
    throw new Error("invalid-engine-ranks");
  }
  return value as number[];
}
function decode(value: unknown): EngineResult {
  const data = record(value);
  if (typeof data["turns"] !== "number" || !Number.isSafeInteger(data["turns"])) { throw new Error("invalid-engine-turns"); }
  const turns = data["turns"];
  if (data["status"] === "solved") {
    const selected: [string, number][] = [];
    for (const [name, rank] of Object.entries(record(data["selected"]))) {
      if (typeof rank !== "number" || !Number.isSafeInteger(rank) || rank < 1) { throw new Error("invalid-engine-selection"); }
      selected.push([name, rank]);
    }
    return { status: "solved", selected: Object.fromEntries(selected), turns };
  }
  if (data["status"] === "budget-exhausted" && typeof data["budget"] === "string") {
    return { status: "budget-exhausted", budget: data["budget"], turns };
  }
  if (data["status"] === "unsatisfiable" && Array.isArray(data["diagnostics"])) {
    const diagnostics = data["diagnostics"].map((item: unknown): EngineDiagnostic => {
      const row = record(item);
      if (typeof row["kind"] !== "string" || typeof row["package"] !== "string") { throw new Error("invalid-engine-diagnostic"); }
      return { kind: row["kind"], package: row["package"], ranks: numbers(row["ranks"]),
        ...(typeof row["dependency"] === "string" ? { dependency: row["dependency"], allowed: numbers(row["allowed"]) } : {}),
        ...(typeof row["reason"] === "string" ? { reason: row["reason"] } : {}) };
    });
    return { status: "unsatisfiable", diagnostics, turns };
  }
  throw new Error("invalid-engine-result:" + String(data["status"]));
}

export async function createEngine(bytes: Uint8Array<ArrayBuffer>): Promise<Engine> {
  const module = await WebAssembly.compile(bytes);
  if (WebAssembly.Module.imports(module).length !== 0) { throw new Error("unexpected-engine-import"); }
  const { exports } = await WebAssembly.instantiate(module);
  const memory = exports["memory"];
  if (!(memory instanceof WebAssembly.Memory)) { throw new Error("engine-memory-missing"); }
  const call = (name: string, args: readonly number[]): unknown => {
    const method = exports[name];
    if (typeof method !== "function") { throw new Error("engine-export-missing:" + name); }
    return Reflect.apply(method, undefined, args);
  };
  let calls = 0;
  return {
    memoryBytes: () => memory.buffer.byteLength,
    calls: () => calls,
    solve: input => {
      const encoded = new TextEncoder().encode(JSON.stringify(input));
      const pointer = call("allocate", [encoded.byteLength]);
      if (typeof pointer !== "number") { throw new Error("engine-allocation-invalid"); }
      let output: { pointer: number; length: number } | undefined;
      try {
        new Uint8Array(memory.buffer, pointer, encoded.byteLength).set(encoded);
        calls += 1;
        const result = call("solve_json", [pointer, encoded.byteLength]);
        if (typeof result !== "bigint") { throw new Error("engine-result-buffer-invalid"); }
        output = { pointer: Number(result >> 32n), length: Number(result & 0xffff_ffffn) };
        if (output.length > 2_097_152) { throw new Error("engine-result-budget"); }
        const text = new TextDecoder().decode(new Uint8Array(memory.buffer, output.pointer, output.length));
        const decoded: unknown = JSON.parse(text);
        return decode(decoded);
      } finally {
        call("deallocate", [pointer, encoded.byteLength]);
        if (output !== undefined) { call("deallocate", [output.pointer, output.length]); }
      }
    },
  };
}
