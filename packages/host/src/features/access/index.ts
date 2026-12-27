export type {
  Access, AccessFacts, AccessRequest, ContributionFacts, Decision, Flow, TargetFacts,
} from "./contracts/access.ts"
export type { Capabilities, CapabilityInfo, CapabilityOrigin } from "./contracts/capabilities.ts"
export type { Caller } from "../installations/contracts/subject.ts"

// Pure permission facts reused by the Host-owned disposable trial adapter.
export { innerNeed } from "./domain/inner-needs.ts"
export { isFields, neededObject } from "./domain/objects.ts"
