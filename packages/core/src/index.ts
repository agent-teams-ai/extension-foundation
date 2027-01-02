export { isContributionOperation } from "./features/contributions/index.ts";
export { createPointContribution } from "./features/contributions/index.ts";
export { contributionLimits, contributionsForBinding, matchPointContributions } from "./features/contributions/index.ts";
export { snapshotMetadata } from "./features/contributions/index.ts";
export type { MetadataValue, MetadataRecord } from "./features/contributions/index.ts";
export type {
  OwnerContract,
  ReadonlyMetadata,
  ContributionOperation,
  ContractReference,
  PointContribution,
  PointContributionFor,
  OperationContract,
  OwnerExtensionPoint,
  OmittedPointContribution,
  PointCompatibilityFailure,
  PointBatchFailure,
  PointEntryFailure,
  PointCompatibilityRefusal,
  SelectedPointContribution,
  PointCompatibilityResult,
  PointCompatibilityResultFor,
  MatchedPointContribution,
  ContributionAtBinding,
} from "./features/contributions/index.ts";
export * from "./features/contract/index.ts";
export { CallError, attempt } from "./features/errors/index.ts";
export type {
  EffectKind, Json, JsonSchema, Manifest, ManifestAction, ManifestContribution, ManifestEvent, ManifestItem,
  ManifestPublicSetting, ManifestNeed, ManifestObject, ManifestOpens, ManifestOperation, ManifestContractReference, ManifestLocalContractReference, ManifestContractEntry, ManifestContractDependency, ManifestPlace, ManifestSetting, ManifestState,
  ManifestView, Named, NeedUse, Opened, Problem,
} from "./features/manifest/index.ts";
export type { ManifestContractDependencySchema, ManifestContractReferenceSchema } from "./features/manifest/index.ts";
export { canonicalJson, collectionOutput, manifestSchema, matchesCollectionTarget, schemaWords } from "./features/manifest/index.ts";
export { contractMiss, unmetNeeds } from "./features/manifest/index.ts";
export type { UnmetNeed } from "./features/manifest/index.ts";
export { describeCapability, describePlugin, withoutTexts, operationShape, collectionShape, collectionContract } from "./features/describe/index.ts";
export type { BuiltFile, BuiltView, DescribeInput, DescribedCapability, DescribeResult, Installed } from "./features/describe/index.ts";
export type { Change, ManifestReading } from "./features/manifest/index.ts";
export { compareSchemas, isExportName, limitCovers, isPluginId, isSegment, isVersion, readManifest } from "./features/manifest/index.ts";
export { checkPackageContents, createPackageEntryGate, isBadPackagePath, manifestText, packageDigest, packageLayout, packageLimits, pluginPackageName } from "./features/package/index.ts";
export type { PackageContents, PackageEntryHeader, PackageStructureCode, PluginFile } from "./features/package/index.ts";
export type { DataPlan, DataProblem } from "./features/manifest/index.ts";

export { dataPlan, stateMapping, olderValue } from "./features/manifest/index.ts";
export type { StatePair, StateMapping, OlderValue } from "./features/manifest/index.ts";

export { isPublicSettingSchema } from "./features/manifest/index.ts";
