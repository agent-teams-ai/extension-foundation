import { deepEqual, equal } from "node:assert/strict";
import test from "node:test";
import { createPointContribution } from "@extension-foundation/core";
import { readAuthoringFacts, previewAuthoringCandidate, explainAuthoringRefusal,
  titleAuthoringProfile, type AuthoringSnapshot } from "./authoring-actions.ts";

const digest = "sha256:" + "a".repeat(64);
const owner = { id: "test/title-rules", revision: 1, contracts: [{ id: "test/title-rule", revision: 1,
  operation: "add", validate: (value: unknown): value is { enabled: boolean } => typeof value === "object" &&
    value !== null && Object.keys(value).length === 1 && "enabled" in value && typeof value.enabled === "boolean" }] } as const;
// This independent schema is a boundary test; CHAIN's real schema is supplied by the packaged kit.
const snapshot: AuthoringSnapshot = { profile: titleAuthoringProfile, scope: "test/author", revision: digest,
  source: "selected-release", complete: true, configuration: "new-rule-required", points: [{
    id: "test/title-rules", revision: 1, operation: "add", dataContract: "test/title-rule", dataRevision: 1,
    publisher: "publisher/heading-test", releaseDigest: digest, target: "node/test", purpose: "title-rule", contractDigest: digest,
  }] };
const request = { scope: "test/author", revision: digest, point: "test/title-rules", pointRevision: 1,
  contractRevision: 1, releaseDigest: digest, target: "node/test", artifactDigest: digest };
const metadata = [createPointContribution(owner, owner.contracts[0], { id: "third", payload: { enabled: true } })];

test("author discovery distinguishes scope, staleness, incompleteness and absence", () => {
  const query = { scope: "test/author", revision: digest, operation: "discover" } as const;
  equal(readAuthoringFacts(snapshot, { ...query, scope: "other/project" }).status, "refused");
  deepEqual(readAuthoringFacts(snapshot, { ...query, scope: "other/project" }), explainAuthoringRefusal("scope-denied", "host"));
  deepEqual(readAuthoringFacts(snapshot, { ...query, revision: "old" }), explainAuthoringRefusal("stale-snapshot", "host"));
  deepEqual(readAuthoringFacts({ ...snapshot, complete: false, points: [] }, query), explainAuthoringRefusal("incomplete-snapshot", "host"));
  deepEqual(readAuthoringFacts({ ...snapshot, points: [] }, query), explainAuthoringRefusal("point-unavailable", "contract"));
  const sensitive = { ...snapshot.points[0]!, privateTitle: "do not disclose" };
  const publicFacts = readAuthoringFacts({ ...snapshot, points: [sensitive] }, query);
  equal(JSON.stringify(publicFacts).includes("do not disclose"), false);
  const configured = readAuthoringFacts({ ...snapshot, configuration: "existing-setting" }, query);
  equal(configured.status === "known" && configured.recommendation, "configure-existing-rule");
});

test("preview uses actual Core admission, binds selected-owner facts and runs no executable", () => {
  const preview = previewAuthoringCandidate(snapshot, request, metadata, [owner]);
  equal(preview.status, "previewed");
  if (preview.status !== "previewed") return;
  equal(preview.execution, "not-checked");
  equal(preview.installation, "not-applied");
  for (const patch of [{ pointRevision: 2 }, { contractRevision: 2 }, { releaseDigest: "sha256:" + "b".repeat(64) }]) {
    deepEqual(previewAuthoringCandidate(snapshot, { ...request, ...patch }, metadata, [owner]),
      explainAuthoringRefusal("revision-incompatible", "contract"));
  }
  deepEqual(previewAuthoringCandidate(snapshot, { ...request, target: "wasm32/extism-v1" }, metadata, [owner]),
    explainAuthoringRefusal("target-incompatible", "host"));
  deepEqual(previewAuthoringCandidate(snapshot, request, [{ ...metadata[0], payload: { enabled: "yes" } }], [owner]),
    { ...explainAuthoringRefusal("invalid-metadata", "contract"), cause: "invalid-contribution-payload" });
  deepEqual(previewAuthoringCandidate(snapshot, request,
    [{ ...metadata[0], contract: { id: "test/title-rule", revision: 2 } }], [owner]),
    { ...explainAuthoringRefusal("invalid-metadata", "contract"), cause: "unsupported-required-revision" });
  const foreign = { ...owner, id: "other/rules" };
  const foreignRow = createPointContribution(foreign, foreign.contracts[0], { id: "third", payload: { enabled: true } });
  deepEqual(previewAuthoringCandidate(snapshot, request, [foreignRow], [foreign]),
    explainAuthoringRefusal("invalid-metadata", "contract"));
});

test("unknown outcome instructs receipt inspection and exposes only allowlisted facts", () => {
  deepEqual(explainAuthoringRefusal("unknown-outcome", "host"), {
    status: "refused", reason: "unknown-outcome", owner: "host",
    next: "Inspect the original operation receipt; do not repeat the action.",
  });
});
