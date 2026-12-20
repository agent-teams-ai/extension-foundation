import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { createPointContribution } from "@extension-foundation/core";
import { titleRuleBinding, titleRulePoint, chainPoints } from "../../fixtures/packaged-artifact/title-rule-contract.ts";
import { createArtifactPublisher, type PublicationRegistry } from "./artifact-publication.ts";
import type { selectedTools } from "./native-tools.ts";

/** Three independent signed releases refer to one exact provider/point identity. */
export async function publishTitleProviderRemoval(directory: string, tools: Pick<Awaited<ReturnType<typeof selectedTools>>, "oras" | "cosign">,
  registry: PublicationRegistry, module: Uint8Array) {
  const artifacts = [];
  for (const role of ["provider", "required", "optional"] as const) {
    const publisher = "publisher/provider-removal-" + role;
    const id = "test.provider-removal-" + role;
    const path = join(directory, role); await mkdir(path);
    const api = await createArtifactPublisher(path, tools, registry, publisher);
    const optional = role === "optional";
    const contributions = JSON.stringify(role === "provider" ? [] : [createPointContribution(titleRulePoint, titleRuleBinding,
      { id: "test/" + role, payload: { label: role, message: "Provider rule" }, required: !optional })]);
    const manifest = JSON.stringify({ publisher, id, version: "1.0.0", target: "wasm32/extism-v1",
      requires: role === "required" ? [{ id: "test.provider-removal-provider", range: "^1.0.0" }] : [],
      host: [], peers: [], optional: [], provides: [], permissions: [],
      pointOffers: role === "provider" ? [chainPoints.title] : [], pointRequirements: role === "provider" ? [] : [{
        contributionId: "test/" + role, owner: { kind: "plugin", publisher: "publisher/provider-removal-provider", id: "test.provider-removal-provider" },
        point: titleRulePoint.id, revision: titleRulePoint.revision, operation: titleRuleBinding.operation,
        dataContract: titleRuleBinding.id, dataRevision: titleRuleBinding.revision, optional }],
    });
    artifacts.push(await api.publishWasm(role, module, {}, undefined, { releaseManifest: manifest, contributions,
      binding: { target: "wasm32/extism-v1", scope: "example/publishing", contract: "test/provider-removal", revision: 1, loader: "extism-title-rule-test-v1" } }));
  }
  assert.equal(new Set(artifacts.map(value => value.trustedPublisher.keyDigest)).size, 3);
  return artifacts;
}
