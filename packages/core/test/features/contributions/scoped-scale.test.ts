import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { matchPointContributions } from "../../../src/features/contributions/index.ts";
import type { OwnerExtensionPoint, PointContribution } from "../../../src/features/contributions/index.ts";

interface Value { readonly label: string }
const inventory: readonly OwnerExtensionPoint<Value>[] = Array.from({ length: 500 }, (_, index) => ({
  id: `feature${index < 250 ? "a" : "b"}/point-${index}`, revision: 1,
  contracts: [{ operation: "add", id: `owner/contract-${index}`, revision: 1,
    validate: (value: unknown): value is Value => typeof value === "object" && value !== null &&
      Object.keys(value).length === 1 && "label" in value && typeof value.label === "string" }],
}));

test("200 distinct complete candidates match bounded host-owned scopes spanning 500 inventory points", () => {
  let selectedCount = 0;
  const started = performance.now();
  for (let index = 0; index < 200; index += 1) {
    // Scope selection belongs to this synthetic host. The complete candidate is matched once.
    const scope = [inventory[index]!, inventory[index + 250]!];
    const candidate: readonly PointContribution<Value>[] = scope.map((point, position) => ({
      schemaVersion: 2, id: `candidate${index}/entry-${position}`,
      extensionPoint: { id: point.id, revision: point.revision },
      contract: { id: point.contracts[0]!.id, revision: point.contracts[0]!.revision },
      operation: "add", required: true, payload: { label: `candidate-${index}-${position}` },
    }));
    const result = matchPointContributions(candidate, scope);
    ok(result.ok, `candidate ${index} must pass as a complete batch`);
    deepEqual(result.selected, candidate);
    deepEqual(result.omitted, []);
    selectedCount += result.selected.length;
  }
  equal(selectedCount, 400);
  // A single sample is diagnostic only; it is not a performance qualification.
  console.log(JSON.stringify({ inventoryPoints: inventory.length, distinctCandidates: 200,
    pointsPerScope: 2, selectedCount, elapsedMs: performance.now() - started,
    maxRssKiB: process.resourceUsage().maxRSS, node: process.version, platform: process.platform, arch: process.arch }));
});
