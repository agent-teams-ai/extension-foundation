// The independent Host replaces this checkout bridge with the installed TEST archive.
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { CandidateEnvelope } from "./candidate-envelope-v2-contract.js";
export { qualifyCandidate, fixtureEncodedByteLimit } from "../../qualification/candidate-envelope-v2.js";
export type { CandidateEnvelope, FixturePoint } from "../../qualification/candidate-envelope-v2.js";

const schema: object = JSON.parse(readFileSync(new URL(
  "../../../docs/qualification/candidate-extension-contribution-v2.schema.json", import.meta.url), "utf8"));
export const validateCandidateEnvelope = new Ajv2020({ strict: true, allErrors: true }).compile<CandidateEnvelope>(schema);
