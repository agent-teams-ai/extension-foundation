/** Public TEST Published Language. No Host implementation or authority is exposed. */
export interface TitleRule { readonly check: (title: string) => string | null }
export interface ReviewApi { readonly title: (value: string) => string }
export interface ReviewCheck { readonly check: (title: string) => readonly string[] }
export interface ReviewAggregate { readonly review: (title: string) => readonly string[] }
export const chainPoints = Object.freeze({
  review: Object.freeze({ point: "test/review-checks", revision: 1, operations: Object.freeze(["add"] as const), dataContract: "test/review-check", dataRevision: 1 }),
  title: Object.freeze({ point: "test/title-rules", revision: 1, operations: Object.freeze(["add"] as const), dataContract: "test/title-rule", dataRevision: 1 }),
});

export interface TitleRuleMetadata { readonly label: string; readonly message: string }
const plainLabel = (value: unknown, max: number): value is string => typeof value === "string" &&
  value.trim().length > 0 && value.length <= max && !/[\u0000-\u001f\u007f<>]/u.test(value) && !value.includes("://");
export const titleRuleMetadata = (value: unknown): value is TitleRuleMetadata => value !== null && typeof value === "object" &&
  Object.keys(value).sort().join(",") === "label,message" && "label" in value && "message" in value &&
  plainLabel(value.label, 64) && plainLabel(value.message, 160);
export const titleRuleBinding = Object.freeze({ id: "test/title-rule", revision: 1, operation: "add", validate: titleRuleMetadata } as const);
export const titleRulePoint = Object.freeze({ id: "test/title-rules", revision: 1, contracts: Object.freeze([titleRuleBinding]) } as const);
export interface HeadingMetadata { readonly kind: "heading-check" }
export const headingMetadata = (value: unknown): value is HeadingMetadata => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).join(",") === "kind" && Object.hasOwn(value, "kind") && "kind" in value && value.kind === "heading-check";
export const headingBinding = Object.freeze({ id: "test/review-check", revision: 1, operation: "add", validate: headingMetadata } as const);
export const headingPoint = Object.freeze({ id: "test/review-checks", revision: 1, contracts: Object.freeze([headingBinding]) } as const);
