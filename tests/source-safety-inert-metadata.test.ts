import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { analyzeSource } from "../architecture/checks/source-safety.mjs";

test("the existing classifier admits direct inert inspection without granting reflective dispatch", async (context) => {
  for (const expression of [
    "Object.getPrototypeOf(value)",
    "Object.getOwnPropertyDescriptor(value, key)",
    "Object.getOwnPropertyDescriptors(value)",
    "Object.getOwnPropertySymbols(value)",
    "Reflect.ownKeys(value)",
  ]) {
    await context.test(expression, () => {
      assert.deepEqual(analyzeSource("inspection.ts", `export const result = ${expression};`).errors, []);
    });
  }
  for (const relativePath of [
    "packages/core/src/features/contributions/contracts.ts",
    "packages/core/src/features/contributions/inert-metadata.ts",
    "packages/core/src/features/contributions/identity.ts",
    "packages/core/src/features/contributions/match-point-contributions.ts",
    "packages/core/src/features/contributions/point-contracts.ts",
    "packages/core/src/features/contributions/index.ts",
    "packages/core/src/features/contributions/create-point-contribution.ts",
    "packages/core/test/features/contributions/carrier.test.ts",
    "packages/core/test/features/contributions/points.test.ts",
  ]) {
    const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
    assert.deepEqual(analyzeSource(relativePath, await readFile(path, "utf8")).errors, [], relativePath);
  }
});

test("inspection permission rejects aliases, callbacks, shadowed or mutated globals", async (context) => {
  for (const source of [
    "const inspect = Object.getPrototypeOf; export const result = inspect(value);",
    "export const result = values.map(Object.getOwnPropertyDescriptors);",
    "const { getPrototypeOf } = Object; export const result = getPrototypeOf(value);",
    "const reflection = Reflect; export const result = reflection.ownKeys(value);",
    "function inspect(Object: unknown) { return Object.getPrototypeOf(value); }",
    "Object.getPrototypeOf = substitute; export const result = Object.getPrototypeOf(value);",
    "Object.assign(Object, replacement); export const result = Object.getPrototypeOf(value);",
    "export const result = Object.getPrototypeOf.call(Object, value);",
    "export const result = Object.getOwnPropertyDescriptor(...args);",
    "export const result = Object?.getPrototypeOf(value);",
    "export const result = Object.getPrototypeOf?.(value);",
    "export const result = Object.getOwnPropertyDescriptor(() => {}, key);",
    "export const result = Object.getPrototypeOf(function operation() {});",
    "export const result = Object.getOwnPropertyDescriptors(Object.getPrototypeOf(value));",
  ]) {
    await context.test(source, () => {
      assert.notEqual(analyzeSource("inspection.ts", source).errors.length, 0, source);
    });
  }
});

test("descriptor and prototype results cannot be invoked or escaped through a local alias", async (context) => {
  for (const source of [
    'Object.getOwnPropertyDescriptor(value, key).value("source")();',
    'Object.getOwnPropertyDescriptor(value, key)?.value?.("source");',
    'new (Object.getOwnPropertyDescriptor(value, key).value)();',
    'Object.getOwnPropertyDescriptor(value, key).value`source`;',
    'const descriptor = Object.getOwnPropertyDescriptor(value, key); descriptor.value("source");',
    'const f = Object.getOwnPropertyDescriptor(value, key).value; f("source");',
    'const descriptor = Object.getOwnPropertyDescriptor(value, key); const f = descriptor.value; f("source");',
    'const descriptor = Object.getOwnPropertyDescriptor(value, key); let f; f = descriptor.value; f("source");',
    'const { value: f } = Object.getOwnPropertyDescriptor(value, key); f("source");',
    'const prototype = Object.getPrototypeOf(value); prototype("source");',
  ]) {
    await context.test(source, () => {
      assert.match(analyzeSource("inspection.ts", source).errors.join("\n"), /reflective (property-descriptor|prototype) access/u);
    });
  }
});

test("the inert-data allowance preserves loader, constructor and computed-dispatch refusals", async (context) => {
  const cases: readonly (readonly [string, RegExp])[] = [
    ["Reflect.apply(operation, value, [])", /reflective runtime access/u],
    ["Reflect.construct(operation, [])", /reflective runtime access/u],
    ["Reflect.get(value, key)", /reflective runtime access/u],
    ["Reflect.ownKeys[method](value)", /computed runtime property access/u],
    ["Object[key](value)", /computed runtime property access/u],
    ["value.constructor('return 1')()", /Function-constructor/u],
    ["Object.getPrototypeOf(value).constructor('return 1')()", /Function-constructor/u],
    ["eval(source)", /eval-based/u],
    ["new Function(source)", /Function-constructor/u],
    ["import(specifier)", /dynamic module loading/u],
    ["process.getBuiltinModule('fs')", /process/u],
    ["require('fs')", /CommonJS/u],
    ["globalThis[key]", /globalThis/u],
  ];
  for (const [expression, expected] of cases) {
    await context.test(expression, () => {
      assert.match(analyzeSource("inspection.ts", `export const result = ${expression};`).errors.join("\n"), expected);
    });
  }
});


test("author metadata reads use only guarded prototypes, unknown data and inert array snapshots", () => {
  for (const source of [
    'const prototype: unknown = Object.getPrototypeOf(input); if (prototype !== Object.prototype && prototype !== null) throw new Error("prototype");',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const id: unknown = descriptor.value; if (typeof id !== "string") throw new Error("id");',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); const row = captured[0];',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; const captured = snapshotMetadata([{ payload: data }]);',
  ]) assert.deepEqual(analyzeSource("packages/core/src/features/contributions/author.ts", source).errors, [], source);
});

test("author metadata recognition does not admit prototype or indexed dispatch", () => {
  for (const source of [
    'const prototype = Object.getPrototypeOf(input); Object.prototype.operation();',
    'const prototype = Object.getPrototypeOf(input); export const result = Object.prototype;',
    'const prototype = Object.getPrototypeOf(input); const Object = replacement; prototype === Object.prototype;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const f = descriptor.value;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const f: unknown = descriptor.value; (f as Function)();',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const f: unknown = descriptor.value; values.map(f);',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; values.map((data as { callback: Callable }).callback);',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; values.map((data as { nested: { callback: Callable } }).nested.callback);',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; const container = { data };',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; const container = { nested: { data } };',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; const container = [data];',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; Object.freeze({ data });',
    'function read() { const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; return data; }',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; const read = () => data;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); export const data: unknown = descriptor.value;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; target.value = data;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; export default data;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; await data;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; throw data;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; new Consumer(data);',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; consume`${data}`;',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; function read(value = data) { return value; }',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; for (const item of data) inspect(item);',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; snapshotMetadata([...data]);',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; snapshotMetadata({ ...data });',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; const container: unknown = data || fallback;',
    'import { snapshotMetadata } from "./inert-metadata.ts"; function read(snapshotMetadata: Callable) { const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; snapshotMetadata({ data }); }',
    'import { snapshotMetadata } from "./other.ts"; const descriptor = Object.getOwnPropertyDescriptor(input, "payload"); const data: unknown = descriptor.value; snapshotMetadata({ data });',
    'import { validId } from "./identity.ts"; function read(validId: Function) { const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const id: unknown = descriptor.value; validId(id); }',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const f: unknown = descriptor.value; const next: unknown = f; (next as Callable)();',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const f: unknown = descriptor.value; new (f as Callable)();',
    'const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const f: unknown = descriptor.value; (f as Callable)`source`;',
    'const captured = operation(value); const row = captured[0];',
    'import { snapshotMetadata } from "./other.ts"; const captured = snapshotMetadata(value); const row = captured[0];',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); captured[0]();',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); const f = captured[0]; f();',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); const row = captured[key];',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); captured[0] = operation;',
    'import { snapshotMetadata } from "./inert-metadata.ts"; function read(snapshotMetadata: Function) { const captured = snapshotMetadata(value); return captured[0]; }',
    'import { snapshotMetadata } from "./inert-metadata.ts"; let captured = snapshotMetadata(value); captured = operations; captured[0]();',
    'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); function read(captured: unknown[]) { return captured[0]; }',
  ]) assert.notEqual(analyzeSource("packages/core/src/features/contributions/author.ts", source).errors.length, 0, source);
});

test("inert helper exemptions require the canonical source graph target", () => {
  const snapshot = 'import { snapshotMetadata } from "./inert-metadata.ts"; const captured = snapshotMetadata(value); const row = captured[0];';
  const predicate = 'import { validId } from "./identity.ts"; const descriptor = Object.getOwnPropertyDescriptor(input, "id"); const id: unknown = descriptor.value; validId(id);';
  for (const filename of ["author.ts", "packages/core/src/features/other/author.ts", "packages/other/src/features/contributions/author.ts"]) {
    assert.notEqual(analyzeSource(filename, snapshot).errors.length, 0);
    assert.notEqual(analyzeSource(filename, predicate).errors.length, 0);
  }
  for (const source of [snapshot, snapshot.replace("./inert-metadata.ts", "./inert-metadata.js"), predicate]) {
    assert.deepEqual(analyzeSource("packages/core/src/features/contributions/author.ts", source).errors, []);
  }
});

test("a type query is erased while a runtime ambient read stays refused", () => {
  assert.deepEqual(analyzeSource("types.ts", "export type Signal = typeof globalThis extends object ? 1 : 2;").errors, []);
  assert.deepEqual(analyzeSource("runtime.ts", "export const signal = globalThis.AbortSignal;").errors,
    ["ambient globalThis runtime access"]);
});
