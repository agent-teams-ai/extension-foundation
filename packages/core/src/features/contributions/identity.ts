import { contributionLimits } from "./contracts.ts";

const identity = /^[a-z][a-z0-9]*(?:[._/-][a-z0-9]+)*$/u;
const ownerIdentity = /^[a-z][a-z0-9]*(?:[._/-][a-z0-9]+)+$/u;

export const validId = (value: unknown, owner = false): value is string =>
  typeof value === "string" && value.length <= contributionLimits.identityUnits &&
  (owner ? ownerIdentity : identity).test(value);

export const validRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
