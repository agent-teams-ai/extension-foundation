import assert from "node:assert/strict";
import { assemblyFor, declareModule, defineContract, implement, type CapabilitiesOf } from "@get-modular/assembly";
import { many, required } from "@get-modular/core";
import type { ReviewApi, ReviewCheck, ReviewAggregate, TitleRule } from "./chain-contract.js";

const Api = defineContract<ReviewApi>()({ id: "test/review-api", revision: 1 });
const Check = defineContract<ReviewCheck>()({ id: "test/review-check", revision: 1 });
const Rule = defineContract<TitleRule>()({ id: "test/title-rule", revision: 1 });
const Aggregate = defineContract<ReviewAggregate>()({ id: "test/review-result", revision: 1 });
interface Map extends CapabilitiesOf<typeof Api>, CapabilitiesOf<typeof Check>, CapabilitiesOf<typeof Rule>, CapabilitiesOf<typeof Aggregate> {}
const owner = { authority: "test-chain", path: ["review"] } as const;
const apiDeclaration = declareModule({ moduleId: "chain/api", implementationId: "chain/api", owner, provides: [Api.provide()], slots: [] });
const ruleDeclaration = declareModule({ moduleId: "chain/rule", implementationId: "chain/rule", owner, provides: [Rule.provide()], slots: [Api.slot("api", required())] });
const builtinDeclaration = declareModule({ moduleId: "chain/builtin", implementationId: "chain/builtin", owner, provides: [Rule.provide()], slots: [] });
const headingDeclaration = declareModule({ moduleId: "chain/heading", implementationId: "chain/heading", owner, provides: [Check.provide()], slots: [Api.slot("api", required()), Rule.slot("rules", many({ min: 1, max: 2 }))] });
const aggregateDeclaration = declareModule({ moduleId: "chain/aggregate", implementationId: "chain/aggregate", owner, provides: [Aggregate.provide()], slots: [Check.slot("checks", many({ min: 1, max: 1 }))] });

/** Static rows are rebuilt as a new composition; never mutate an active many(). */
export async function composeTitleChain(values: { readonly api: ReviewApi; readonly rule: TitleRule; readonly heading: (api: ReviewApi, rules: readonly TitleRule[]) => ReviewCheck; readonly aggregate: (checks: readonly ReviewCheck[]) => ReviewAggregate }, external = true) {
  const api = implement<Map>()(apiDeclaration, async () => ({ instance: values.api, capabilities: { [Api.id]: values.api } }));
  const rule = implement<Map>()(ruleDeclaration, async ({ api }) => {
    const port: TitleRule = { check: title => values.rule.check(api.title(title)) };
    return { instance: port, capabilities: { [Rule.id]: port } };
  });
  const builtin = implement<Map>()(builtinDeclaration, async () => {
    const port: TitleRule = { check: title => title.length > 256 ? "Title exceeds 256 characters" : null };
    return { instance: port, capabilities: { [Rule.id]: port } };
  });
  const heading = implement<Map>()(headingDeclaration, async ({ api, rules }) => {
    // Failure propagates; a failed rule cannot become an empty successful result.
    const port = values.heading(api, rules);
    return { instance: port, capabilities: { [Check.id]: port } };
  });
  const aggregate = implement<Map>()(aggregateDeclaration, async ({ checks }) => {
    const port = values.aggregate(checks);
    return { instance: port, capabilities: { [Aggregate.id]: port } };
  });
  const result = await assemblyFor<Map>().prepare({ profileId: "test/title-chain", modules: external ? [api, builtin, rule, heading, aggregate] : [api, builtin, heading, aggregate], roots: { review: aggregate }, bindings: [
    { consumerImplementationId: "chain/heading", slotId: "rules", providerImplementationIds: external ? ["chain/builtin", "chain/rule"] : ["chain/builtin"] },
    { consumerImplementationId: "chain/aggregate", slotId: "checks", providerImplementationIds: ["chain/heading"] },
  ] });
  assert.equal(result.status, "prepared");
  if (result.status !== "prepared") throw new Error("chain-composition-refused");
  assert.deepEqual(result.composition.plan.roots, ["chain/aggregate"]);
  assert.deepEqual(result.composition.plan.bindings.map(row => ({ consumer: row.consumerImplementationId, slot: row.slotId,
    providers: row.providerImplementationIds })).sort((a, b) => (a.consumer + a.slot).localeCompare(b.consumer + b.slot)), [
    { consumer: "chain/aggregate", slot: "checks", providers: ["chain/heading"] },
    { consumer: "chain/heading", slot: "api", providers: ["chain/api"] },
    { consumer: "chain/heading", slot: "rules", providers: external ? ["chain/builtin", "chain/rule"] : ["chain/builtin"] },
    ...(external ? [{ consumer: "chain/rule", slot: "api", providers: ["chain/api"] }] : []),
  ]);
  const run = await result.prepared.run({});
  if (run.status !== "succeeded") throw new Error("chain-construction-refused");
  return run.roots.review;
}

/** A genuine reciprocal GM dependency fails preparation, before either factory runs. */
export async function refuseTitleCycle() {
  let calls = 0;
  const a = implement<Map>()(declareModule({ moduleId: "cycle/api", implementationId: "cycle/api", owner,
    provides: [Api.provide()], slots: [Rule.slot("rule", required())] }), async () => { calls++; return { instance: undefined, capabilities: { [Api.id]: { title: (title: string) => title } } }; });
  const b = implement<Map>()(declareModule({ moduleId: "cycle/rule", implementationId: "cycle/rule", owner,
    provides: [Rule.provide()], slots: [Api.slot("api", required())] }), async () => { calls++; return { instance: undefined, capabilities: { [Rule.id]: { check: () => null } } }; });
  const result = await assemblyFor<Map>().prepare({ profileId: "test/title-cycle", modules: [a, b], roots: { a } });
  assert.equal(result.status, "failed");
  assert.equal(calls, 0);
  if (result.status === "failed") assert.ok(result.diagnostics?.some(row => row.code === "graph.cycle"));
  return result;
}
