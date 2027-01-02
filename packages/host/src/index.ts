export type { RecordKind, StoredRecord, PluginStorage, ConditionalRecord, InstallationSlots } from "./features/installations/contracts/storage.ts"
export type { Caller, Subject } from "./features/installations/contracts/subject.ts"
export type { PluginFiles, PluginFile } from "./features/plugin-instance/contracts/files.ts"
export { PluginFileUnavailable } from "./features/plugin-instance/contracts/files.ts"
export { snapshotPackage, validateResourceTuple, verifiedResource, pluginResourceLimit } from "./features/plugin-instance/adapters/verified-files.ts"
export type { CapabilityInfo, Capabilities, CapabilityOrigin } from "./features/access/contracts/capabilities.ts"
export type { PackageSource, SourceVersion } from "./features/packages/contracts/source.ts"
export { openHost } from "./open-host.ts"
export { oneOwner } from "./features/rights/adapters/one-owner.ts"
export type { Rights, RightsQuestion } from "./features/rights/contracts/rights.ts"
export type { SecretStore, ShownOrigins } from "./features/settings/contracts/secrets.ts"
export type { ActivityFilter, PluginHistory, HistoryLine, HistoryObject } from "./features/history/contracts/lines.ts"
export type { ObjectId } from "./features/installations/contracts/object.ts"
export { HostError } from "./features/commands/contracts/host-error.ts"
export type {
  Activity,
  ActivityCursor,
  ActivityPage,
  Allowed,
  Because,
  CallOptions,
  ChangeAction,
  ChoiceReview,
  OperationStatus,
  Changed,
  Connection,
  Grant,
  HistoryFilter,
  HostOptions,
  InstallPreview,
  UpdatePreview,
  RollbackData,
  RollbackPreview,
  RemovalPreview,
  Missing,
  NeedProblem,
  PermissionItem,
  Permissions,
  Question,
  QuestionAnswer,
  Questionnaire,
  Wider,
  PluginView,
  NewerVersion,
  NewerVersionsReport,
} from "./features/commands/contracts/host.ts"
export type { Conflict, PlacedItem } from "./features/actions/contracts/items.ts"
export type { AdoptionStatus, CleanupStatus } from "./features/commands/contracts/operation.ts"
export type { ApplicationCollection } from "./features/actions/collection.ts"
export type { QuestionItem } from "./features/questions/contracts/question.ts"
export type { DiagnosticEntry } from "./features/diagnostics/contracts/entry.ts"
export type { Answer, GraphLink, GraphNode, LinkKind, NodeKind, Relations } from "./features/relation-graph/contracts/relations.ts"
export type { CleanupReport } from "./features/running/contracts/report.ts"

export type { Area, Host, ConnectionDisplayPolicy } from "./public-host.ts"
export type { Area as CommandArea, Host as CommandHost } from "./features/commands/contracts/host.ts"
export type { ConnectionDisplayPolicy as ConnectionDisplayPolicyOf } from "./features/connections/contracts/display.ts"
export type { AssetDelivery, AssetLease } from "./features/connections/index.ts"
export type { AssetRequest, ClaimFacet, ClaimScope, ClaimWriter, ViewFrom } from "./features/connections/contracts/claim.ts"
export type { OrdinaryDraftField, ViewOpen } from "./features/commands/contracts/view-data.ts"
export type { ConnectionDisplayPolicy as ConnectionVisibilityPolicy } from "./features/commands/contracts/connection.ts"

export { applicationCollection } from "./application-collection.ts"
export type { CollectionFinding } from "./application-collection.ts"
