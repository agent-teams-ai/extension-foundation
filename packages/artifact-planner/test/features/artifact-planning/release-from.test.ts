import { deepEqual, equal, ok } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { Manifest } from "@extension-foundation/core";
import { affectedChain, artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, releaseFrom, releaseManifest,
  type PlannerInput, type Release } from "../../../src/features/artifact-planning/index.ts";

const digest = (digit: number) => `sha256:${digit.toString(16).padStart(64, "0")}`;
const manifest = (id: string, requires: Manifest["requires"] = [], over: Partial<Manifest> = {}): Manifest => ({
  format: 1, id, version: "1.0.0", title: "T", builtWith: "0.2.0", contributes: [], needs: [],
  opens: { places: [], items: [], operations: [], events: [] }, requires, state: [], settings: [], environment: [], files: [], ...over,
});
const needs = (plugin: string, optional = false): Manifest["requires"][number] =>
  ({ plugin, range: ">=1.0.0", contributions: [], optional });

test("a release is derived from a manifest and survives its JSON form", () => {
  const release = releaseFrom(manifest("carol/rules", [needs("bob/history"), needs("ann/extra", true)], {
    needs: [{ id: "host/b.write", contract: digest(0) }, { id: "host/a.read", contract: digest(0) }],
  }), digest(1));
  deepEqual(release, {
    publisher: "local", id: "carol/rules", version: "1.0.0", target: "any", digest: digest(1),
    requires: [{ id: "bob/history", range: ">=1.0.0" }], optional: [{ id: "ann/extra", range: ">=1.0.0" }],
    host: [], peers: [], provides: [], pointOffers: [], pointRequirements: [], permissions: ["host/a.read", "host/b.write"],
  });
  deepEqual(readReleaseManifest(releaseManifest(release), digest(1)), release);
  equal(releaseFrom(manifest("a/p", [], { publisher: "acme" }), digest(1)).publisher, "acme");
});

const plan = async (releases: readonly Release[], plugins: readonly string[], root: string, over: Partial<PlannerInput> = {}) => {
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(new URL("../../../dist/solver.wasm", import.meta.url))));
  const input: PlannerInput = { policy: artifactPlannerPolicy, snapshot: "test/snapshot-1", window: "explicit-release",
    complete: true, plugins, releases, manifests: Object.fromEntries(releases.map(value => [value.digest, releaseManifest(value)])),
    scope: "test/host", target: "any", expectedRevision: "1", hostRevision: "1", roots: [{ id: root, range: "1.0.0" }],
    bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [], changes: { add: plugins, remove: [], replace: [] },
    limits: { bytes: 1_000_000, candidates: 2000, packages: 2000, edges: 2000, depth: 10, turns: 1000, diagnostics: 10 } };
  return planner.plan({ ...input, ...over });
};

test("a release ID of 200 characters is planned", async () => {
  const id = `a/${"p".repeat(198)}`;
  equal((await plan([releaseFrom(manifest(id), digest(1))], [id], id)).status, "planned");
});

test("a missing plugin of the chain is named, not the one that needs it", async () => {
  const carol = releaseFrom(manifest("carol/rules", [needs("bob/history")]), digest(1));
  const result = await plan([carol], ["carol/rules"], "carol/rules");
  ok(result.status === "refused");
  deepEqual(result.details, ["bob/history"]);
});

test("only the affected chain of 1,000 plugins reaches the planner", () => {
  const rest = Array.from({ length: 996 }, (_, index) => releaseFrom(manifest(`z/p${index}`), digest(10 + index)));
  const chain = [
    releaseFrom(manifest("b/history"), digest(1)),
    releaseFrom(manifest("c/rules", [needs("b/history")]), digest(2)),
    releaseFrom(manifest("a/extra"), digest(3)),
    releaseFrom(manifest("d/view", [needs("c/rules"), needs("a/extra", true)]), digest(4)),
  ];
  const releases = [...rest, ...chain];
  equal(releases.length, 1000);
  const affected = affectedChain(releases, ["b/history", "missing/plugin"]);
  deepEqual(affected.map(release => release.id), ["a/extra", "b/history", "c/rules", "d/view"]);
  deepEqual(affectedChain(releases, ["a/extra"]), affected);
  deepEqual(affectedChain(releases, ["missing/plugin"]), []);
});

test("a prior lock is narrowed to the affected chain together with the roots and plugins", async () => {
  const history = releaseFrom(manifest("b/history"), digest(1));
  const other = releaseFrom(manifest("z/other"), digest(2));
  const chain = affectedChain([history, other], ["b/history"]);
  const locked = ({ publisher, id, version, target, digest }: Release) => ({ publisher, id, version, target, digest });
  const prior = (releases: readonly Release[]) => ({ changes: { add: [], remove: [], replace: [] },
    prior: { policy: artifactPlannerPolicy, target: "any", scope: "test/host", entries: releases.map(locked), pointBindings: [] } });
  const full = await plan(chain, ["b/history"], "b/history", prior([history, other]));
  ok(full.status === "refused");
  deepEqual([full.reason, full.details], ["change-set-exceeded", ["remove:z/other"]]);
  equal((await plan(chain, ["b/history"], "b/history", prior([history]))).status, "planned");
});
