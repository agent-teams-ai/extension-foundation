import type { CandidateEnvelope } from "./candidate-envelope-v2-contract.js";
export type { CandidateEnvelope, CandidateOperation } from "./candidate-envelope-v2-contract.js";

/** Two TEST owners' semantic contracts; neither is an EF public SPI. */
export interface ReviewSettings {
  readonly limit: number;
}
export interface QuotaSettings {
  readonly capacity: number;
  readonly queues: readonly string[];
}
/**
 * TEST semantic contract: title length uses JavaScript UTF-16 code units.
 * A title within limit produces null and does not invoke format. Otherwise the
 * finding is `Title length ${title.length} exceeds ${settings.limit}`; an optional
 * formatter receives it exactly once and its return value is the finding.
 * publishFinding invokes the supplied receiver once and returns its boolean.
 * Formatter/receiver exceptions propagate unchanged; neither operation retries.
 */
export interface ReviewPlugin {
  readonly review: (title: string, settings: ReviewSettings, format?: (finding: string) => string) => string | null;
  readonly publishFinding: (finding: string, receive: (finding: string) => boolean) => boolean;
}
/** TEST inputs have non-negative occupied <= capacity; free is capacity - occupied.
 * Admission requires a declared queue and occupied < capacity, without side effects.
 */
export interface QuotaPlugin {
  readonly admitQueue: (queue: string, occupied: number, settings: QuotaSettings) =>
    { readonly allowed: boolean; readonly free: number };
}
export type ReviewContribution = CandidateEnvelope<ReviewSettings> & {
  readonly extensionPoint: { readonly id: "document/review"; readonly revision: 1 };
  readonly contract: { readonly id: "document/review-rule"; readonly revision: 1 };
  readonly operation: "add";
};
export type QuotaContribution = CandidateEnvelope<QuotaSettings> & {
  readonly extensionPoint: { readonly id: "scheduler/admission"; readonly revision: 1 };
  readonly contract: { readonly id: "scheduler/quota"; readonly revision: 5 };
  readonly operation: "add";
};

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function reviewSettings(value: unknown): value is ReviewSettings {
  return record(value) && Object.keys(value).length === 1 && Object.hasOwn(value, "limit") &&
    typeof value.limit === "number" && Number.isSafeInteger(value.limit) && value.limit >= 1 && value.limit <= 200;
}

export function quotaSettings(value: unknown): value is QuotaSettings {
  return record(value) && Object.keys(value).length === 2 && Object.hasOwn(value, "capacity") &&
    Object.hasOwn(value, "queues") && typeof value.capacity === "number" &&
    Number.isSafeInteger(value.capacity) && value.capacity >= 1 && value.capacity <= 64 &&
    Array.isArray(value.queues) && value.queues.length >= 1 && value.queues.length <= 8 &&
    value.queues.every(queue => typeof queue === "string" && /^[a-z][a-z0-9-]{0,31}$/u.test(queue)) &&
    new Set(value.queues).size === value.queues.length;
}
