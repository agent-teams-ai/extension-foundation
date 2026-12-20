import assert from "node:assert/strict";
import { assemblyFor, declareModule, defineContract, implement, input, type CapabilitiesOf, type SuccessfulComposition, type Assembly } from "@get-modular/assembly";
import { many, required } from "@get-modular/core";
import { checkNamespaces, checkWiring, type WiringOracle } from "@get-modular/conformance";

/** Refused/unknown native outcomes throw. This port carries no cleanup or grant authority. */
export type InvokeTitleGuest = (title: string) => Promise<"fits" | "remark">;
interface BaseTitle { readonly validate: InvokeTitleGuest }
export interface AsyncRule { readonly check: (title: string) => Promise<readonly string[]> }
interface AsyncReview { readonly review: (title: string) => Promise<readonly string[]> }
interface ThirdGuest { readonly invoke: InvokeTitleGuest; readonly message: string }
const Base = defineContract<BaseTitle>()({ id: "test/wasm-title-input", revision: 1 });
const Rule = defineContract<AsyncRule>()({ id: "test/wasm-title-rule", revision: 1 });
export const wasmTitleRuleContract = Rule;
const Check = defineContract<AsyncRule>()({ id: "test/wasm-review-check", revision: 1 });
const ReviewGuest = defineContract<InvokeTitleGuest>()({ id: "test/wasm-review-guest", revision: 1 });
const HeadingGuest = defineContract<InvokeTitleGuest>()({ id: "test/wasm-heading-guest", revision: 1 });
const Third = defineContract<ThirdGuest>()({ id: "test/wasm-third-guest", revision: 1 });
interface Map extends CapabilitiesOf<typeof Base>, CapabilitiesOf<typeof Rule>, CapabilitiesOf<typeof Check>,
  CapabilitiesOf<typeof ReviewGuest>, CapabilitiesOf<typeof HeadingGuest>, CapabilitiesOf<typeof Third> {}
const owner = { authority: "wasm", path: ["isolated-review"] } as const;
const baseDeclaration = declareModule({ moduleId: "wasm/base", implementationId: "wasm/base", owner,
  provides: [Base.provide()], slots: [ReviewGuest.slot("guest", required())] });
const ruleDeclaration = declareModule({ moduleId: "wasm/rule", implementationId: "wasm/rule", owner,
  provides: [Rule.provide()], slots: [Base.slot("base", required()), Third.slot("guest", required())] });
const builtinDeclaration = declareModule({ moduleId: "wasm/builtin", implementationId: "wasm/builtin", owner, provides: [Rule.provide()], slots: [] });
const headingDeclaration = declareModule({ moduleId: "wasm/heading", implementationId: "wasm/heading", owner, provides: [Check.provide()],
  slots: [Base.slot("base", required()), HeadingGuest.slot("guest", required()), Rule.slot("rules", many({ min: 1, max: 2 }))] });
const aggregateDeclaration = declareModule({ moduleId: "wasm/aggregate", implementationId: "wasm/aggregate", owner, provides: [],
  slots: [Check.slot("checks", many({ min: 1, max: 1 }))] });
const reviewInput = input<Map>()(declareModule({ moduleId: "wasm/review-guest", implementationId: "wasm/review-guest", owner,
  provides: [ReviewGuest.provide()], slots: [] }));
const headingInput = input<Map>()(declareModule({ moduleId: "wasm/heading-guest", implementationId: "wasm/heading-guest", owner,
  provides: [HeadingGuest.provide()], slots: [] }));
const thirdInput = input<Map>()(declareModule({ moduleId: "wasm/third-guest", implementationId: "wasm/third-guest", owner,
  provides: [Third.provide()], slots: [] }));

const base = implement<Map>()(baseDeclaration, async ({ guest }) => {
  const port: BaseTitle = { validate: guest };
  return { instance: port, capabilities: { [Base.id]: port } };
});
const rule = implement<Map>()(ruleDeclaration, async ({ base, guest }) => {
  const port: AsyncRule = { check: async title => {
    if (await base.validate(title) === "remark") return Object.freeze(["Review requires a nonempty title"]);
    return Object.freeze(await guest.invoke(title) === "remark" ? [guest.message] : []);
  } };
  return { instance: port, capabilities: { [Rule.id]: port } };
});
const builtin = implement<Map>()(builtinDeclaration, async () => {
  const port: AsyncRule = { check: async title => Object.freeze(title.length > 80 ? ["Title exceeds 80 characters"] : []) };
  return { instance: port, capabilities: { [Rule.id]: port } };
});
const heading = implement<Map>()(headingDeclaration, async ({ base, guest, rules }) => {
  const port: AsyncRule = { check: async title => {
    if (await base.validate(title) === "remark") return Object.freeze(["Review requires a nonempty title"]);
    if (await guest(title) === "fits") return Object.freeze([]);
    const findings: string[] = [];
    for (const rule of rules) findings.push(...await rule.check(title));
    return Object.freeze(findings);
  } };
  return { instance: port, capabilities: { [Check.id]: port } };
});
const aggregate = implement<Map>()(aggregateDeclaration, async ({ checks }) => {
  const port: AsyncReview = { review: async title => {
    const findings: string[] = [];
    for (const check of checks) findings.push(...await check.check(title));
    return Object.freeze(findings);
  } };
  return { instance: port, capabilities: {} };
});
const roots = { review: aggregate } as const;
const inputs = { review: reviewInput, heading: headingInput, third: thirdInput } as const;
const builtinInputs = { review: reviewInput, heading: headingInput } as const;
const withBuiltinRows = [
  { consumerImplementationId: "wasm/heading", slotId: "rules", providerImplementationIds: ["wasm/builtin", "wasm/rule"] },
  { consumerImplementationId: "wasm/aggregate", slotId: "checks", providerImplementationIds: ["wasm/heading"] },
] as const;
const externalRows = [
  { consumerImplementationId: "wasm/heading", slotId: "rules", providerImplementationIds: ["wasm/rule"] },
  { consumerImplementationId: "wasm/aggregate", slotId: "checks", providerImplementationIds: ["wasm/heading"] },
] as const;
const builtinRows = [
  { consumerImplementationId: "wasm/heading", slotId: "rules", providerImplementationIds: ["wasm/builtin"] },
  { consumerImplementationId: "wasm/aggregate", slotId: "checks", providerImplementationIds: ["wasm/heading"] },
] as const;

/** Independent oracle includes every row, including the three explicit per-run role inputs. */
function assertWasmWiring(composition: SuccessfulComposition, variant: "with-builtin" | "external" | "builtin") {
  const plan = composition.plan;
  const declarations = variant === "builtin" ? [baseDeclaration, builtinDeclaration, headingDeclaration, aggregateDeclaration,
    reviewInput.declaration, headingInput.declaration] : variant === "external" ? [baseDeclaration, ruleDeclaration, headingDeclaration,
    aggregateDeclaration, reviewInput.declaration, headingInput.declaration, thirdInput.declaration] : [baseDeclaration, builtinDeclaration,
    ruleDeclaration, headingDeclaration, aggregateDeclaration, reviewInput.declaration, headingInput.declaration, thirdInput.declaration];
  checkNamespaces({ namespace: "wasm", declarations });
  checkWiring(composition, [titleWiringOracle(variant)], { declarations });
  assert.deepEqual(plan.roots, ["wasm/aggregate"]);
  assert.deepEqual(plan.bindings.map(row => [row.consumerImplementationId, row.slotId, row.providerImplementationIds])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))), [
    ["wasm/aggregate", "checks", ["wasm/heading"]], ["wasm/base", "guest", ["wasm/review-guest"]],
    ["wasm/heading", "base", ["wasm/base"]], ["wasm/heading", "guest", ["wasm/heading-guest"]],
    ["wasm/heading", "rules", variant === "with-builtin" ? ["wasm/builtin", "wasm/rule"] : variant === "external" ? ["wasm/rule"] : ["wasm/builtin"]],
    ...(variant === "builtin" ? [] : [["wasm/rule", "base", ["wasm/base"]], ["wasm/rule", "guest", ["wasm/third-guest"]]]),
  ]);
}

function titleWiringOracle(variant: "with-builtin" | "external" | "builtin"): WiringOracle {
  return { providers: {
    "test/wasm-title-input": "wasm/base", "test/wasm-review-check": "wasm/heading",
    "test/wasm-title-rule": variant === "with-builtin" ? ["wasm/builtin", "wasm/rule"] : variant === "external" ? "wasm/rule" : "wasm/builtin",
    "test/wasm-review-guest": "wasm/review-guest", "test/wasm-heading-guest": "wasm/heading-guest",
    ...(variant === "builtin" ? {} : { "test/wasm-third-guest": "wasm/third-guest" }),
  }, roots: ["wasm/aggregate"], rows: [
    { consumer: "wasm/aggregate", slot: "checks", providers: ["wasm/heading"] },
    { consumer: "wasm/heading", slot: "rules", providers: variant === "with-builtin" ? ["wasm/builtin", "wasm/rule"] : variant === "external" ? ["wasm/rule"] : ["wasm/builtin"] },
  ] };
}
export type TitleChainCapabilityMap = Map;
export const wasmTitleEntries = { base, builtin, rule, heading, aggregate } as const;
export const prepareWasmTitleWithBuiltin = (api: Assembly<Map>) => api.prepare({ profileId: "test/wasm-title-with-builtin", modules: [base, builtin, rule, heading, aggregate], roots, inputs, bindings: withBuiltinRows });
export const prepareWasmTitleExternal = (api: Assembly<Map>) => api.prepare({ profileId: "test/wasm-title-external", modules: [base, rule, heading, aggregate], roots, inputs, bindings: externalRows });
export const prepareWasmTitleBuiltin = (api: Assembly<Map>) => api.prepare({ profileId: "test/wasm-title-builtin", modules: [base, builtin, heading, aggregate], roots, inputs: builtinInputs, bindings: builtinRows });
const api = assemblyFor<Map>();
const prepareWithBuiltin = () => prepareWasmTitleWithBuiltin(api);
const prepareExternal = () => prepareWasmTitleExternal(api);
const prepareBuiltin = () => prepareWasmTitleBuiltin(api);
export const titleWasmRunInputs = (guests: { readonly review: InvokeTitleGuest; readonly heading: InvokeTitleGuest;
  readonly third: InvokeTitleGuest; readonly message: string }) => ({
    review: { [ReviewGuest.id]: guests.review }, heading: { [HeadingGuest.id]: guests.heading },
    third: { [Third.id]: { invoke: guests.third, message: guests.message } },
  });
export const titleWasmBuiltinRunInputs = (guests: { readonly review: InvokeTitleGuest; readonly heading: InvokeTitleGuest }) => ({
  review: { [ReviewGuest.id]: guests.review }, heading: { [HeadingGuest.id]: guests.heading },
});
let withBuiltinPreparation: ReturnType<typeof prepareWithBuiltin> | undefined;
let externalPreparation: ReturnType<typeof prepareExternal> | undefined;
let builtinPreparation: ReturnType<typeof prepareBuiltin> | undefined;

/** Static profile variants. Host-owned invocation values enter only through declared run inputs. */
export async function composeWasmTitleChain(guests: { readonly review: InvokeTitleGuest; readonly heading: InvokeTitleGuest;
  readonly third: InvokeTitleGuest; readonly message: string }, external = true, includeBuiltin = true) {
  if (external) {
    const result = includeBuiltin
      ? await (withBuiltinPreparation ??= prepareWithBuiltin())
      : await (externalPreparation ??= prepareExternal());
    if (result.status !== "prepared") throw new Error("wasm-chain-composition-refused");
    assertWasmWiring(result.composition, includeBuiltin ? "with-builtin" : "external");
    const run = await result.prepared.run({ inputs: titleWasmRunInputs(guests) });
    if (run.status !== "succeeded") throw new Error("wasm-chain-construction-refused");
    return run.roots.review;
  }
  if (!includeBuiltin) throw new Error("wasm-chain-empty-rules");
  const result = await (builtinPreparation ??= prepareBuiltin());
  if (result.status !== "prepared") throw new Error("wasm-chain-composition-refused");
  assertWasmWiring(result.composition, "builtin");
  const run = await result.prepared.run({ inputs: titleWasmBuiltinRunInputs(guests) });
  if (run.status !== "succeeded") throw new Error("wasm-chain-construction-refused");
  return run.roots.review;
}

/** Real reciprocal runtime dependencies fail before either factory or any native guest runs. */
export async function refuseWasmTitleCycle() {
  let factories = 0;
  const cycleOwner = { authority: "wasm-cycle", path: ["negative"] } as const;
  const base = implement<Map>()(declareModule({ moduleId: "wasm-cycle/base", implementationId: "wasm-cycle/base", owner: cycleOwner,
    provides: [Base.provide()], slots: [Rule.slot("rule", required())] }), async () => {
    factories++;
    const port: BaseTitle = { validate: async () => "fits" };
    return { instance: port, capabilities: { [Base.id]: port } };
  });
  const rule = implement<Map>()(declareModule({ moduleId: "wasm-cycle/rule", implementationId: "wasm-cycle/rule", owner: cycleOwner,
    provides: [Rule.provide()], slots: [Base.slot("base", required())] }), async () => {
    factories++;
    const port: AsyncRule = { check: async () => [] };
    return { instance: port, capabilities: { [Rule.id]: port } };
  });
  const prepared = await assemblyFor<Map>().prepare({ profileId: "test/wasm-title-cycle", modules: [base, rule], roots: { base } });
  assert.equal(prepared.status, "failed");
  if (prepared.status === "failed") assert.ok(prepared.diagnostics?.some(value => value.code === "graph.cycle"));
  assert.equal(factories, 0);
  return { reason: "graph.cycle", factories };
}


/** Named installed TEST adoption gate; every mutant fails before native invocation or any factory run. */
export async function assertTitleChainConformance() {
  const variants = [await (withBuiltinPreparation ??= prepareWithBuiltin()), await (externalPreparation ??= prepareExternal()),
    await (builtinPreparation ??= prepareBuiltin())];
  for (const [index, result] of variants.entries()) {
    if (result.status !== "prepared") throw new Error("title-conformance-preparation-refused");
    assertWasmWiring(result.composition, index === 0 ? "with-builtin" : index === 1 ? "external" : "builtin");
  }
  const mutant = await api.prepare({ profileId: "test/wasm-title-order-mutant", modules: [base, builtin, rule, heading, aggregate], roots, inputs,
    bindings: [
      { consumerImplementationId: "wasm/heading", slotId: "rules", providerImplementationIds: ["wasm/rule", "wasm/builtin"] },
      { consumerImplementationId: "wasm/aggregate", slotId: "checks", providerImplementationIds: ["wasm/heading"] },
    ] });
  if (mutant.status !== "prepared") throw new Error("title-mutant-must-be-valid-gm");
  assert.throws(() => assertWasmWiring(mutant.composition, "with-builtin"),
    (cause: unknown) => cause !== null && typeof cause === "object" && "code" in cause && cause.code === "conformance.wiring.mismatch");
  assert.throws(() => checkNamespaces({ namespace: "wasm", declarations: [{ ...baseDeclaration, owner: { ...owner, authority: "wrong" } }] }),
    (cause: unknown) => cause !== null && typeof cause === "object" && "code" in cause && cause.code === "conformance.namespaces.violation");
  const cycle = await refuseWasmTitleCycle();
  return { variants: 3, orderedRowMutant: "conformance.wiring.mismatch", namespaceMutant: "conformance.namespaces.violation", cycle };
}
