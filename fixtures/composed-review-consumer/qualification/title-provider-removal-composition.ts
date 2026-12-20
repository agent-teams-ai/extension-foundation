import assert from "node:assert/strict";
import { defineContract, declareModule, implement, input, type CapabilitiesOf, type Assembly, type SuccessfulComposition } from "@get-modular/assembly";
import { optional, required } from "@get-modular/core";
import { checkNamespaces, checkWiring, type WiringOracle } from "@get-modular/conformance";
export interface Provider { readonly check: (title: string, signal: AbortSignal) => Promise<string> }
export interface Generation { readonly allowed: () => boolean; readonly read: () => void; readonly native: Provider["check"] }
export interface Neighbor { readonly settings: Readonly<{neighbor:string; revision:string}>; readonly invoke: () => number; readonly recordConstruction: () => void }
export type DomainInvocation = { readonly status: "returned"; readonly value: readonly string[] } | { readonly status: "refused" };
export interface DomainRuntime { readonly invoke: (title: string, signal: AbortSignal) => Promise<DomainInvocation> }
export const RequiredRuntime = defineContract<DomainRuntime>()({ id: "provider-removal/required-runtime", revision: 1 });
export const OptionalRuntime = defineContract<DomainRuntime>()({ id: "provider-removal/optional-runtime", revision: 1 });
export const Provider = defineContract<Provider>()({ id: "provider-removal/provider", revision: 1 });
export const Generation = defineContract<Generation>()({ id: "provider-removal/generation", revision: 1 });
export const Neighbor = defineContract<Neighbor>()({ id: "provider-removal/neighbor-state", revision: 1 });
export interface ProviderRemovalMap extends CapabilitiesOf<typeof Provider>, CapabilitiesOf<typeof Generation>, CapabilitiesOf<typeof Neighbor>, CapabilitiesOf<typeof RequiredRuntime>, CapabilitiesOf<typeof OptionalRuntime> {}
const owner = { authority: "provider-removal", path: ["test"] } as const;
const generationInput = input<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/generation-input", implementationId: "provider-removal/generation-input", owner, provides: [Generation.provide()], slots: [] }));
const neighborInput = input<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/neighbor-input", implementationId: "provider-removal/neighbor-input", owner, provides: [Neighbor.provide()], slots: [] }));
const requiredRuntimeInput = input<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/required-runtime-input", implementationId: "provider-removal/required-runtime-input", owner, provides: [RequiredRuntime.provide()], slots: [] }));
const optionalRuntimeInput = input<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/optional-runtime-input", implementationId: "provider-removal/optional-runtime-input", owner, provides: [OptionalRuntime.provide()], slots: [] }));
const requiredDomain = implement<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/required-domain", implementationId: "provider-removal/required-domain", owner,
  provides: [], slots: [RequiredRuntime.slot("runtime", required())] }), async ({ runtime }) => ({ instance: runtime, capabilities: {} }));
const optionalDomain = implement<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/optional-domain", implementationId: "provider-removal/optional-domain", owner,
  provides: [], slots: [OptionalRuntime.slot("runtime", required())] }), async ({ runtime }) => ({ instance: runtime, capabilities: {} }));
const provider = implement<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/provider", implementationId: "provider-removal/provider", owner,
  provides: [Provider.provide()], slots: [Generation.slot("generation", required())] }), async ({ generation }) => {
  const port: Provider = { check: (title, signal) => { assert.ok(generation.allowed()); return generation.native(title, signal); } };
  return { instance: port, capabilities: { [Provider.id]: port } };
});
const requiredConsumer = implement<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/required", implementationId: "provider-removal/required", owner,
  provides: [], slots: [Generation.slot("generation", required()), Provider.slot("provider", required())] }), async ({ generation, provider }) => ({
  instance: async (title: string, signal: AbortSignal) => { assert.ok(generation.allowed()); generation.read(); return Object.freeze([await provider.check(title, signal)]); }, capabilities: {},
}));
const optionalConsumer = implement<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/optional", implementationId: "provider-removal/optional", owner,
  provides: [], slots: [Generation.slot("generation", required()), Provider.slot("provider", optional())] }), async ({ generation, provider }) => ({
  instance: async (title: string, signal: AbortSignal) => { assert.ok(generation.allowed()); generation.read(); return Object.freeze([provider === undefined ? "optional-provider-absent" : await provider.check(title, signal)]); }, capabilities: {},
}));
const neighbor = implement<ProviderRemovalMap>()(declareModule({ moduleId: "provider-removal/neighbor", implementationId: "provider-removal/neighbor", owner,
  provides: [], slots: [Neighbor.slot("state", required())] }), async ({ state }) => { state.recordConstruction(); return { instance: state, capabilities: {} }; });
export const entries = { provider, requiredConsumer, optionalConsumer, neighbor, generationInput, neighborInput, requiredRuntimeInput, optionalRuntimeInput, requiredDomain, optionalDomain } as const;
export const runInputs = (generation: Generation) => ({ generation: { [Generation.id]: generation } });
export const hostInputs = (state: Neighbor, required: DomainRuntime, optional: DomainRuntime) => ({ neighbor: { [Neighbor.id]: state }, requiredRuntime: { [RequiredRuntime.id]: required }, optionalRuntime: { [OptionalRuntime.id]: optional } });
export const prepareRequired = (api: Assembly<ProviderRemovalMap>) => api.prepare({ profileId: "test/provider-removal-required", modules: [provider, requiredConsumer], roots: { consumer: requiredConsumer }, inputs: { generation: generationInput },
  bindings: [{ consumerImplementationId: "provider-removal/required", slotId: "provider", providerImplementationIds: ["provider-removal/provider"] }] });
export const prepareOptionalPresent = (api: Assembly<ProviderRemovalMap>) => api.prepare({ profileId: "test/provider-removal-optional-present", modules: [provider, optionalConsumer], roots: { consumer: optionalConsumer }, inputs: { generation: generationInput },
  bindings: [{ consumerImplementationId: "provider-removal/optional", slotId: "provider", providerImplementationIds: ["provider-removal/provider"] }] });
export const prepareOptionalAbsent = (api: Assembly<ProviderRemovalMap>) => api.prepare({ profileId: "test/provider-removal-optional-absent", modules: [optionalConsumer], roots: { consumer: optionalConsumer }, inputs: { generation: generationInput },
  bindings: [{ consumerImplementationId: "provider-removal/optional", slotId: "provider", providerImplementationIds: [] }] });
export const prepareHost = (api: Assembly<ProviderRemovalMap>) => api.prepare({ profileId: "test/provider-removal-neighbor", modules: [neighbor, requiredDomain, optionalDomain], roots: { neighbor, required: requiredDomain, optional: optionalDomain }, inputs: { neighbor: neighborInput, requiredRuntime: requiredRuntimeInput, optionalRuntime: optionalRuntimeInput } });
export const prepareRequiredAbsent = (api: Assembly<ProviderRemovalMap>) => api.prepare({ profileId: "test/provider-removal-required-absent", modules: [requiredConsumer], roots: { consumer: requiredConsumer }, inputs: { generation: generationInput } });
export type ProviderRemovalVariant = "required" | "optional-present" | "optional-absent" | "neighbor";
export function assertProviderRemovalWiring(composition: SuccessfulComposition, variant: ProviderRemovalVariant) {
  if (variant === "neighbor") {
    const declarations = [neighbor.declaration, neighborInput.declaration, requiredDomain.declaration, optionalDomain.declaration, requiredRuntimeInput.declaration, optionalRuntimeInput.declaration];
    checkNamespaces({ namespace: "provider-removal", declarations });
    checkWiring(composition, [{providers:{"provider-removal/neighbor-state":"provider-removal/neighbor-input", "provider-removal/required-runtime":"provider-removal/required-runtime-input", "provider-removal/optional-runtime":"provider-removal/optional-runtime-input"},roots:["provider-removal/neighbor","provider-removal/required-domain","provider-removal/optional-domain"],rows:[
      {consumer:"provider-removal/neighbor",slot:"state",providers:["provider-removal/neighbor-input"]},
      {consumer:"provider-removal/required-domain",slot:"runtime",providers:["provider-removal/required-runtime-input"]},
      {consumer:"provider-removal/optional-domain",slot:"runtime",providers:["provider-removal/optional-runtime-input"]}]}],{declarations});
    return;
  }
  const consumer = variant === "required" ? "provider-removal/required" : "provider-removal/optional";
  const present = variant !== "optional-absent";
  const declarations = present ? [provider.declaration, variant === "required" ? requiredConsumer.declaration : optionalConsumer.declaration, generationInput.declaration] : [optionalConsumer.declaration,generationInput.declaration];
  checkNamespaces({ namespace: "provider-removal", declarations });
  const oracle: WiringOracle = { providers: { "provider-removal/generation": "provider-removal/generation-input", ...(present ? { "provider-removal/provider": "provider-removal/provider" } : {}) }, roots: [consumer], rows: [
    {consumer,slot:"generation",providers:["provider-removal/generation-input"]}, {consumer,slot:"provider",providers:present?["provider-removal/provider"]:[]},
    ...(present ? [{consumer:"provider-removal/provider",slot:"generation",providers:["provider-removal/generation-input"]}] : []),
  ] };
  checkWiring(composition, [oracle], { declarations });
}
