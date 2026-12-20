import assert from "node:assert/strict";
import { assemblyFor, declareModule } from "@get-modular/assembly";
import { checkNamespaces, contractSuite, isolate, runContractSuite, smoke, type ContractSubject } from "@get-modular/conformance";
import { Provider, entries, prepareRequired, prepareOptionalPresent, prepareOptionalAbsent, prepareHost, prepareRequiredAbsent,
  runInputs, hostInputs, assertProviderRemovalWiring, type Generation, type Neighbor, type ProviderRemovalMap } from "./title-provider-removal-composition.js";

const hasCode = (code: string) => (cause: unknown) => cause !== null && typeof cause === "object" && "code" in cause && cause.code === code;
const native: Provider["check"] = async title => {
  if (title === "fail") throw new Error("TEST-provider-failure");
  return "fits";
};
const suite = contractSuite(Provider, {
  "returns the provider result": async port => { assert.equal(await port.check("title", new AbortController().signal), "fits"); },
  "does not turn provider failure into a successful absence": async port => {
    await assert.rejects(port.check("fail", new AbortController().signal), /TEST-provider-failure/u);
  },
});

/** Passive C6 graph tests; these fakes never import or launch the native executor. */
export async function assertProviderRemovalCmsConformance() {
  let reads = 0;
  const generation: Generation = { allowed: () => true, read: () => { reads++; }, native };
  let neighborCalls = 0;
  const state: Neighbor = { settings: Object.freeze({ neighbor: "kept", revision: "TEST/1" }), invoke: () => ++neighborCalls, recordConstruction: () => {} };
  const api = assemblyFor<ProviderRemovalMap>();
  const preparations = [await prepareRequired(api), await prepareOptionalPresent(api), await prepareOptionalAbsent(api), await prepareHost(api)];
  const variants = ["required", "optional-present", "optional-absent", "neighbor"] as const;
  for (const [index, prepared] of preparations.entries()) {
    assert.equal(prepared.status, "prepared");
    const variant = variants[index]; assert.ok(variant !== undefined);
    if (prepared.status === "prepared") assertProviderRemovalWiring(prepared.composition, variant);
  }
  const attempts = [
    await smoke({ api, compose: prepareRequired, inputs: runInputs(generation) }),
    await smoke({ api, compose: prepareOptionalPresent, inputs: runInputs(generation) }),
    await smoke({ api, compose: prepareOptionalAbsent, inputs: runInputs(generation) }),
    await smoke({ api, compose: prepareHost, inputs: hostInputs(state, { invoke: async () => ({ status: "returned", generationId: "TEST/required", value: [] }) }, { invoke: async () => ({ status: "returned", generationId: "TEST/optional", value: [] }) }) }),
  ];
  assert.deepEqual(attempts.map(steps => steps.length), [5, 5, 3, 7]);
  assert.ok(attempts.every(steps => steps.every(step => step.report.complete)));
  assert.equal(reads, 0, "construction must not invoke consumer commands");
  assert.equal(neighborCalls, 0);
  const missing = await prepareRequiredAbsent(api);
  assert.equal(missing.status, "failed");
  if (missing.status === "failed") assert.equal(missing.error.code, "assembly.prepare.unresolved-binding");
  const missingOptionalRow = await api.prepare({ profileId: "test/provider-removal-missing-row-mutant", modules: [entries.optionalConsumer],
    roots: { consumer: entries.optionalConsumer }, inputs: { generation: entries.generationInput } });
  assert.equal(missingOptionalRow.status, "failed");
  if (missingOptionalRow.status === "failed") assert.equal(missingOptionalRow.error.code, "assembly.prepare.unresolved-binding");
  const present = preparations[1]; assert.ok(present !== undefined && present.status === "prepared");
  assert.throws(() => assertProviderRemovalWiring(present.composition, "optional-absent"), hasCode("conformance.wiring.mismatch"));
  assert.throws(() => checkNamespaces({ namespace: "provider-removal", declarations: [{ ...entries.provider.declaration,
    owner: { authority: "wrong", path: ["test"] } }] }), hasCode("conformance.namespaces.violation"));
  await using provider = await isolate(entries.provider, { dependencies: { generation } });
  await using required = await isolate(entries.requiredConsumer, { dependencies: { generation, provider: provider.capabilities[Provider.id] } });
  await using optional = await isolate(entries.optionalConsumer, { dependencies: { generation, provider: undefined } });
  await using neighbor = await isolate(entries.neighbor, { dependencies: { state } });
  assert.deepEqual(await required.instance("title", new AbortController().signal), ["fits"]);
  assert.deepEqual(await optional.instance("title", new AbortController().signal), ["optional-provider-absent"]);
  assert.equal(reads, 2);
  assert.equal(neighbor.instance, state); assert.equal(neighbor.instance.invoke(), 1);
  const fake = declareModule({ moduleId: "provider-removal/test-fake", implementationId: "provider-removal/test-fake",
    owner: { authority: "provider-removal", path: ["test"] }, provides: [Provider.provide()], slots: [] });
  checkNamespaces({ namespace: "provider-removal", declarations: [fake] });
  const subjects: readonly ContractSubject<typeof Provider>[] = [
    { name: "fake", declaration: fake, create: () => ({ check: native }) },
    { name: "provider", declaration: entries.provider.declaration, create: async ({ resources }) => {
      const built = await isolate(entries.provider, { dependencies: { generation }, within: resources });
      return built.capabilities[Provider.id];
    } },
  ];
  const cases: (() => Promise<void>)[] = [];
  for (const subject of subjects) runContractSuite(suite, subject, (_name, body) => { cases.push(body); });
  for (const body of cases) await body();
  return { roots: 4, smokeAttempts: attempts.map(steps => steps.length), contractCases: cases.length,
    requiredAbsent: "assembly.prepare.unresolved-binding", optionalRowAbsent: "assembly.prepare.unresolved-binding",
    bindingMutant: "conformance.wiring.mismatch", namespaceMutant: "conformance.namespaces.violation", nativeExecution: "not-exercised" };
}
