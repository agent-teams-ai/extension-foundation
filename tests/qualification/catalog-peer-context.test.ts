import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";
import { publishedPeerRanges } from "../../architecture/checks/plugin-qualification/core-peer.ts";
import { assertRetainedLmuPeerProjection, effectPeerProfile, installCatalogConsumer } from "./catalog/install-consumer.ts";
import { assertProjectDependencies } from "./artifact/project-packet.ts";
import { projectKitProfile } from "../fixtures/packaged-artifact/project-kit-profile.ts";
import { titleKitProfile, titleLmuVersion } from "../fixtures/packaged-artifact/title-kit-profile.ts";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const record = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
const approved = record(parse(await readFile(join(repository, "pnpm-lock.yaml"), "utf8")));
const tools = record(record(record(approved.importers)["."]).devDependencies);
const reviewed = { packages: record(approved.packages), snapshots: record(approved.snapshots), tools };

test("installed Title packet permits only its explicitly selected current TEST cohort", () => {
  const manifest = { devDependencies: { "@get-modular/conformance": "0.7.0", "@get-modular/resources": "0.3.0" } };
  const packages = { "@get-modular/conformance@0.7.0": {}, "@get-modular/resources@0.3.0": {} };
  const lock = stringify({ packages });
  assert.doesNotThrow(() => assertProjectDependencies(lock, titleKitProfile, manifest));
  assert.throws(() => assertProjectDependencies(lock, projectKitProfile, manifest), /Unexpected selected dependency/u);
  assert.throws(() => assertProjectDependencies(lock, titleKitProfile, {}), /Unexpected Title dependency declaration/u);
  for (const [name, previous] of [["@get-modular/conformance", "0.6.0"], ["@get-modular/resources", "0.2.3"]] as const) {
    const stale = { devDependencies: { ...manifest.devDependencies, [name]: previous } };
    assert.throws(() => assertProjectDependencies(lock, titleKitProfile, stale), /Unexpected Title dependency declaration/u);
    const mixed = stringify({ packages: { ...packages, [name + "@" + previous]: {} } });
    assert.throws(() => assertProjectDependencies(mixed, titleKitProfile, manifest), /Unexpected Title dependency resolution/u);
  }
  assert.throws(() => assertProjectDependencies("", titleKitProfile, manifest), /Unexpected Title dependency resolution/u);
  for (const name of ["@ef-qualification/review-authoring-host", "@ef-qualification/candidate-admission", "@mikro-orm/core", "@mikro-orm/postgresql"]) {
    const forbidden = stringify({ packages: { ...packages, [name + "@1.0.0"]: {} } });
    assert.throws(() => assertProjectDependencies(forbidden, titleKitProfile, manifest), /Unexpected selected dependency/u);
  }
  assert.doesNotThrow(() => assertProjectDependencies("", projectKitProfile, {}));
});

test("Title's installed LMU lock requires the exact optional peer projection", () => {
  const peerDependencies = { "@get-modular/resources": "0.3.0", "@mikro-orm/core": "7.2.14", "@mikro-orm/postgresql": "7.2.14" };
  const peerDependenciesMeta = Object.fromEntries(Object.keys(peerDependencies).map(name => [name, { optional: true }]));
  assert.doesNotThrow(() => assertRetainedLmuPeerProjection({ peerDependencies, peerDependenciesMeta }, titleLmuVersion));
  for (const version of ["0.2.3", "^0.2.2 || ^0.3.0"]) {
    const stale = { ...peerDependencies, "@get-modular/resources": version };
    assert.throws(() => assertRetainedLmuPeerProjection({ peerDependencies: stale, peerDependenciesMeta }, titleLmuVersion),
      { code: "ERR_ASSERTION" });
  }
  assert.throws(() => assertRetainedLmuPeerProjection({ peerDependencies, peerDependenciesMeta: {
    ...peerDependenciesMeta, "@get-modular/resources": { optional: false },
  } }, titleLmuVersion), { code: "ERR_ASSERTION" });
});

test("production native Effect excludes only the optional testing peer context", () => {
  const projected = effectPeerProfile(reviewed, false);
  assert.equal(projected.version, "0.4.0(@get-modular/assembly@0.9.0)(@get-modular/core@0.9.0)(effect@4.2.2)");
  assert.deepEqual(projected.snapshot, { dependencies: {
    "@get-modular/assembly": "0.9.0", "@get-modular/core": "0.9.0", effect: "4.2.2",
  } });
});

test("explicit native TEST conformance retains its exact Resources peer context", () => {
  const selected = effectPeerProfile(reviewed, true);
  assert.equal(selected.version, record(tools["@get-modular/effect"]).version);
  assert.deepEqual(selected.snapshot.optionalDependencies, {
    "@get-modular/conformance": "0.7.0(@get-modular/assembly@0.9.0)(@get-modular/core@0.9.0)(@get-modular/resources@0.3.0)",
  });
  assert.deepEqual(selected.snapshot, reviewed.snapshots["@get-modular/effect@" + selected.version]);
});

test("a mandatory or additional native peer cannot be silently projected", () => {
  const mandatory = structuredClone(reviewed);
  record(record(mandatory.packages["@get-modular/effect@0.4.0"]).peerDependenciesMeta)["@get-modular/conformance"] = { optional: false };
  assert.throws(() => effectPeerProfile(mandatory, false), /reviewed optional native testing peer/u);
  const extra = structuredClone(reviewed);
  const key = "@get-modular/effect@" + String(record(tools["@get-modular/effect"]).version);
  record(extra.snapshots[key]).optionalDependencies = { ...record(record(extra.snapshots[key]).optionalDependencies), unexpected: "1.0.0" };
  assert.throws(() => effectPeerProfile(extra, false), /only reviewed optional edge/u);
});

test("cold consumer verification still refuses unselected packages and changed registry bytes", async context => {
  const parent = await mkdtemp(join(tmpdir(), "ef-closure-controls-"));
  context.after(() => rm(parent, { recursive: true, force: true }));
  const archive = join(parent, "core.tgz");
  const bytes = Buffer.from("controlled local archive bytes for the lock verifier");
  await writeFile(archive, bytes);
  const coreKey = "@extension-foundation/core@file:" + archive;
  const typeboxKey = "typebox@1.4.12";
  const coreImporter = record(record(approved.importers)["packages/core"]);
  const fixtureApproved = {
    importers: { ".": { devDependencies: {} }, "packages/core": coreImporter },
    packages: { [typeboxKey]: reviewed.packages[typeboxKey] },
    snapshots: { [typeboxKey]: reviewed.snapshots[typeboxKey] },
  };
  const valid = {
    packages: {
      [coreKey]: { resolution: { integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64") },
        peerDependencies: { react: publishedPeerRanges.react }, peerDependenciesMeta: { react: { optional: true } } },
      [typeboxKey]: structuredClone(reviewed.packages[typeboxKey]),
    } as Record<string, unknown>,
    snapshots: { [coreKey]: { dependencies: { typebox: "1.4.12" } }, [typeboxKey]: reviewed.snapshots[typeboxKey] },
  };
  for (const control of ["valid", "unselected-testing-peer", "undeclared-package", "changed-integrity"] as const) {
    await context.test(control, async () => {
      const root = await mkdtemp(join(parent, control + "-"));
      const consumer = await mkdtemp(join(parent, "consumer-"));
      await writeFile(join(root, "pnpm-lock.yaml"), stringify(fixtureApproved));
      const actual = structuredClone(valid);
      if (control === "unselected-testing-peer") {
        actual.packages["@get-modular/conformance@0.7.0"] = reviewed.packages["@get-modular/conformance@0.7.0"];
      }
      if (control === "undeclared-package") {
        actual.packages["unexpected@1.0.0"] = {};
      }
      if (control === "changed-integrity") {
        record(actual.packages[typeboxKey]).resolution = { integrity: "sha512-unreviewed" };
      }
      let installs = 0;
      const pnpm = async (args: readonly string[]): Promise<void> => {
        installs += 1;
        if (args.includes("--lockfile-only")) {
          await writeFile(join(consumer, "pnpm-lock.yaml"), stringify(actual));
        } else {
          assert.ok(args.includes("--offline") && args.includes("--frozen-lockfile"));
        }
      };
      const run = () => installCatalogConsumer(root, consumer, { "@extension-foundation/core": archive }, pnpm, false);
      if (control === "valid") { await run(); assert.equal(installs, 2); }
      else { await assert.rejects(run, /No undeclared registry package|Unreviewed registry bytes/u); assert.equal(installs, 1); }
    });
  }
});
