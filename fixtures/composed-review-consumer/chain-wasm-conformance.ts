import assert from "node:assert/strict";
import { assemblyFor, declareModule } from "@get-modular/assembly";
import { checkNamespaces, contractSuite, isolate, runContractSuite, smoke, type ContractSubject } from "@get-modular/conformance";
import { assertTitleChainConformance, prepareWasmTitleBuiltin, prepareWasmTitleExternal, prepareWasmTitleWithBuiltin,
  titleWasmBuiltinRunInputs, titleWasmRunInputs, wasmTitleEntries, wasmTitleRuleContract,
  type AsyncRule, type TitleChainCapabilityMap } from "./chain-wasm-composition.js";

/** Pure contract fakes: these assertions make no native-execution or physical-cleanup claim. */
const guests = {
  review: async () => "fits" as const,
  heading: async () => "remark" as const,
  third: async (title: string) => title.length > 80 ? "remark" as const : "fits" as const,
  message: "Title exceeds 80 characters",
};
const dependencies = {
  base: { validate: guests.review },
  guest: { invoke: guests.third, message: guests.message },
};
const suite = contractSuite(wasmTitleRuleContract, {
  "ordinary title has no finding": async rule => {
    assert.deepEqual(await rule.check("Ordinary title"), []);
  },
  "a finding is immutable bounded plain text": async rule => {
    const result = await rule.check("a".repeat(81));
    assert.equal(result.length, 1);
    assert.equal(Object.isFrozen(result), true);
    assert.match(result[0]!, /^[\p{L}\p{N} .,():!?'-]{1,160}$/u);
  },
});

/** Current CMS checks for only the three passive Title TEST roots and their rule contract. */
export async function assertTitleCmsConformance() {
  const wiring = await assertTitleChainConformance();
  const api = assemblyFor<TitleChainCapabilityMap>();
  const allInputs = titleWasmRunInputs(guests);
  const builtinInputs = titleWasmBuiltinRunInputs(guests);
  const smokeSteps = [
    await smoke({ api, compose: prepareWasmTitleWithBuiltin, inputs: allInputs }),
    await smoke({ api, compose: prepareWasmTitleExternal, inputs: allInputs }),
    await smoke({ api, compose: prepareWasmTitleBuiltin, inputs: builtinInputs }),
  ];
  for (const steps of smokeSteps) {
    assert.ok(steps.some(step => step.inject === "none" && step.outcome === "succeeded"));
    assert.ok(steps.some(step => step.inject === "fail"));
    assert.ok(steps.some(step => step.inject === "abort"));
    assert.ok(steps.every(step => step.report.complete));
  }
  // Each actual module entry is exercised with typed fakes through its real factory.
  await using builtin = await isolate(wasmTitleEntries.builtin, { dependencies: {} });
  await using external = await isolate(wasmTitleEntries.rule, { dependencies });
  assert.deepEqual(await builtin.capabilities[wasmTitleRuleContract.id].check("Ordinary title"), []);
  assert.deepEqual(await external.capabilities[wasmTitleRuleContract.id].check("Ordinary title"), []);
  await using base = await isolate(wasmTitleEntries.base, { dependencies: { guest: guests.review } });
  assert.equal(await base.capabilities["test/wasm-title-input"].validate("Ordinary title"), "fits");
  await using aggregate = await isolate(wasmTitleEntries.aggregate, {
    dependencies: { checks: [{ check: async () => Object.freeze([]) }] },
  });
  assert.deepEqual(await aggregate.instance.review("Ordinary title"), []);
  const fakeDeclaration = declareModule({ moduleId: "wasm/test-rule-fake", implementationId: "wasm/test-rule-fake",
    owner: { authority: "wasm", path: ["test-fakes"] }, provides: [wasmTitleRuleContract.provide()], slots: [] });
  checkNamespaces({ namespace: "wasm", declarations: [fakeDeclaration] });
  const subjects: readonly ContractSubject<typeof wasmTitleRuleContract>[] = [
    { name: "owner-fake", declaration: fakeDeclaration, create: () => ({
      check: async title => Object.freeze(title.length > 80 ? ["Title exceeds 80 characters"] : []),
    }) },
    { name: "builtin", declaration: wasmTitleEntries.builtin.declaration, create: async ({ resources }) => {
      const isolated = await isolate(wasmTitleEntries.builtin, { dependencies: {}, within: resources });
      return isolated.capabilities[wasmTitleRuleContract.id];
    } },
    { name: "external", declaration: wasmTitleEntries.rule.declaration, create: async ({ resources }) => {
      const isolated = await isolate(wasmTitleEntries.rule, { dependencies, within: resources });
      return isolated.capabilities[wasmTitleRuleContract.id];
    } },
  ];
  const cases: { readonly name: string; readonly body: () => Promise<void> }[] = [];
  for (const subject of subjects) runContractSuite(suite, subject, (name, body) => { cases.push({ name, body }); });
  for (const item of cases) await item.body();
  // A failing external dependency must remain a rejected check, never a successful empty result.
  const failed: AsyncRule = { check: async () => { throw new Error("TEST-rule-failure"); } };
  await using heading = await isolate(wasmTitleEntries.heading, {
    dependencies: { base: dependencies.base, guest: guests.heading, rules: [failed] },
  });
  await assert.rejects(heading.capabilities["test/wasm-review-check"].check("Ordinary title"), /TEST-rule-failure/u);
  return { wiring, roots: smokeSteps.length, smokeAttempts: smokeSteps.map(steps => steps.length), contractCases: cases.length,
    resources: "passive-factories-only", nativeExecution: "not-exercised" };
}
