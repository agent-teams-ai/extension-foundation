/** Small, fixed, trusted Wasm witnesses; this is not a plugin compiler or admission parser. */
type ValueType = 0x7f | 0x7e;
interface Import {
  readonly namespace: string;
  readonly name: string;
  readonly parameters: readonly ValueType[];
  readonly results: readonly ValueType[];
}
interface FunctionBody { readonly name: string; readonly body: readonly number[]; readonly localI32?: boolean }

const unsigned = (input: number): number[] => {
  const bytes: number[] = [];
  let value = input;
  do { const byte = value & 127; value = Math.floor(value / 128); bytes.push(byte | (value === 0 ? 0 : 128)); } while (value !== 0);
  return bytes;
};
const vector = (rows: readonly (readonly number[])[]): number[] => [...unsigned(rows.length), ...rows.flat()];
const name = (value: string): number[] => { const bytes = [...new TextEncoder().encode(value)]; return [...unsigned(bytes.length), ...bytes]; };
const section = (id: number, bytes: readonly number[]): number[] => [id, ...unsigned(bytes.length), ...bytes];
const signature = (parameters: readonly ValueType[], results: readonly ValueType[]): number[] =>
  [0x60, ...unsigned(parameters.length), ...parameters, ...unsigned(results.length), ...results];

function wasm(imports: readonly Import[], functions: readonly FunctionBody[], boundedMemory = false): Uint8Array<ArrayBuffer> {
  const types = [...imports.map(value => signature(value.parameters, value.results)), signature([], [])];
  const bodies = functions.map(value => {
    const body = [...(value.localI32 ? [1, 1, 0x7f] : [0]), ...value.body, 0x0b];
    return [...unsigned(body.length), ...body];
  });
  return new Uint8Array([
    0, 97, 115, 109, 1, 0, 0, 0,
    ...section(1, vector(types)),
    ...(imports.length === 0 ? [] : section(2, vector(imports.map((value, index) =>
      [...name(value.namespace), ...name(value.name), 0, ...unsigned(index)])))),
    ...section(3, vector(functions.map(() => unsigned(imports.length)))),
    ...(boundedMemory ? section(5, [1, 1, 1, 2]) : []),
    ...section(7, vector([
      ...functions.map((value, index) => [...name(value.name), 0, ...unsigned(imports.length + index)]),
      ...(boundedMemory ? [[...name("memory"), 2, 0]] : []),
    ])),
    ...section(10, vector(bodies)),
  ]);
}

const effect: Import = { namespace: "qualification", name: "receive", parameters: [0x7f], results: [] };
const input: Import = { namespace: "extism:host/env", name: "input_offset", parameters: [], results: [0x7e] };

// (func (export "run") (call $receive (i32.add (i32.const 7) (i32.const 3))))
export const arithmeticEffect = wasm([effect], [{ name: "run", body: [0x41, 7, 0x41, 3, 0x6a, 0x10, 0] }]);

/** Imports are intentionally absent from the selected no-WASI capability map. */
export const unavailableImport = (namespace: string, field: string): Uint8Array<ArrayBuffer> => wasm([
  { namespace, name: field, parameters: [], results: [] },
], [{ name: "run", body: [0x10, 0] }]);

// (func (export "run") (drop (call $http_request (call $input_offset) (i64.const 0))))
export const httpRequest = wasm([input, {
  namespace: "extism:host/env", name: "http_request", parameters: [0x7e, 0x7e], results: [0x7e],
}], [{ name: "run", body: [0x10, 0, 0x42, 0, 0x10, 1, 0x1a] }]);

// (func (export "run") (call $var_set (call $input_offset) (call $input_offset)))
// (func (export "read") (call $report (call $var_get (call $input_offset))))
export const storeVariable = wasm([input, {
  namespace: "extism:host/env", name: "var_set", parameters: [0x7e, 0x7e], results: [],
}, {
  namespace: "extism:host/env", name: "var_get", parameters: [0x7e], results: [0x7e],
}, {
  namespace: "qualification", name: "report", parameters: [0x7e], results: [],
}], [
  { name: "run", body: [0x10, 0, 0x10, 0, 0x10, 1] },
  { name: "read", body: [0x10, 0, 0x10, 2, 0x10, 3] },
]);

// Trusted module declares (memory 1 2). Two one-page grows return 1, then -1.
export const boundedLinearMemory = wasm([effect], [{ name: "run", body: [
  0x41, 1, 0x40, 0, 0x10, 0, 0x41, 1, 0x40, 0, 0x10, 0,
] }], true);

// Trusted finite workload, not an exploit or unbounded loop. SDK timeout owns stopping it.
// (call $receive (i32.const 1)); count down 1,000,000,000 iterations; export a separate useful ping.
export const finiteWork = wasm([effect], [
  { name: "run", localI32: true, body: [
    0x41, 1, 0x10, 0, 0x41, 0x80, 0x94, 0xeb, 0xdc, 0x03, 0x21, 0,
    0x03, 0x40, 0x20, 0, 0x41, 1, 0x6b, 0x22, 0, 0x0d, 0, 0x0b,
  ] },
  { name: "ping", body: [0x41, 2, 0x10, 0] },
]);
