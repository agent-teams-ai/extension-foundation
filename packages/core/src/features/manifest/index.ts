export { canonicalJson } from "./canonical-json.ts";
export { isExportName } from "./export-name.ts";
export { manifestSchema } from "./schema.ts";
export type { ManifestContractDependencySchema, ManifestContractReferenceSchema } from "./schema.ts";
export { schemaWords } from "./schema-words.ts";
export type {
  EffectKind, Json, JsonSchema, Manifest, ManifestAction, ManifestContribution, ManifestEvent, ManifestItem,
  ManifestPublicSetting, ManifestNeed, ManifestObject, ManifestOpens, ManifestOperation, ManifestContractReference, ManifestLocalContractReference, ManifestContractEntry, ManifestContractDependency, ManifestPlace, ManifestSetting, ManifestState,
  ManifestView, Named, NeedUse, Opened, Problem,
} from "./types.ts";
export { compareSchemas } from "./compare-schemas.ts";
export type { Change } from "./compare-schemas.ts";
export { readManifest } from "./read-manifest.ts";
export { isPluginId, isSegment, isStepName, isVersion } from "./ids.ts";
export { manifestLimits } from "./limits.ts";
export type { ManifestReading } from "./read-manifest.ts";
export { limitCovers } from "./limit-covers.ts";

export type { DataPlan, DataProblem } from "./data-plan.ts";

export { dataPlan, stateMapping } from "./data-plan.ts";
export type { StatePair, StateMapping } from "./data-plan.ts";
export { olderValue } from "./older-value.ts";
export type { OlderValue } from "./older-value.ts";

export { collectionOutput } from "./collection-output.ts";
export { matchesCollectionTarget } from "./collection-target.ts";
export { isPublicSettingSchema, isPublicSettingSource } from "./public-settings.ts";

export { contractMiss, unmetNeeds } from "./compatibility.ts";
export type { UnmetNeed } from "./compatibility.ts";
