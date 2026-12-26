export { canonicalJson } from "./canonical-json.ts";
export { isExportName } from "./export-name.ts";
export { manifestSchema } from "./schema.ts";
export { schemaWords } from "./schema-words.ts";
export type {
  EffectKind, Json, JsonSchema, Manifest, ManifestAction, ManifestContribution, ManifestEvent, ManifestItem,
  ManifestNeed, ManifestObject, ManifestOpens, ManifestOperation, ManifestPlace, ManifestSetting, ManifestState,
  ManifestView, Named, NeedUse, Opened, Problem,
} from "./types.ts";
export { compareSchemas } from "./compare-schemas.ts";
export type { Change } from "./compare-schemas.ts";
export { readManifest } from "./read-manifest.ts";
export { isPluginId, isSegment, isVersion } from "./ids.ts";
export type { ManifestReading } from "./read-manifest.ts";
export { limitCovers } from "./limit-covers.ts";
