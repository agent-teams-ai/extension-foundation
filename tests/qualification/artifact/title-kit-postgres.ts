import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import type { Pnpm } from "./author-project.ts";
import { copyProjectKit, type ProjectKit } from "./project-packet.ts";
import { sha256 } from "./native-tools.ts";
import { titleKitProfile, titleLmuVersion, titleLmuDigest } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

const object = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
type PeerLock = { readonly packages: Readonly<Record<string, string>>;
  readonly snapshots: Readonly<Record<string, unknown>>; readonly overrides: Readonly<Record<string, string>> };
const peers = { "@mikro-orm/core": "7.2.14", "@mikro-orm/postgresql": "7.2.14" };

/** Explicit Title TEST SQL installation. The ordinary 0.4 project route stays independent. */
export async function installTitleProjectSql(repository: string, directory: string, pnpm: Pnpm, project: ProjectKit) {
  assert.equal(project.facts.profile, titleKitProfile);
  assert.deepEqual(project.facts.lmu, { version: titleLmuVersion, sha256: "sha256:" + titleLmuDigest });
  await copyProjectKit(project, directory);
  const source = join(repository, "tests/fixtures/packaged-artifact/vendor/lmu-title-postgres-peer-lock.json");
  const approvedBytes = await readFile(source);
  const approved = JSON.parse(approvedBytes.toString("utf8")) as PeerLock;
  const manifestPath = join(directory, "package.json");
  const workspacePath = join(directory, "pnpm-workspace.yaml");
  const lockPath = join(directory, "pnpm-lock.yaml");
  const original = object(parse(await readFile(lockPath, "utf8")));
  const manifest = object(JSON.parse(await readFile(manifestPath, "utf8")));
  await writeFile(manifestPath, JSON.stringify({ ...manifest, dependencies: { ...object(manifest.dependencies), ...peers } }, null, 2));
  const workspace = object(parse(await readFile(workspacePath, "utf8")));
  await writeFile(workspacePath, stringify({ ...workspace, overrides: { ...object(workspace.overrides), ...approved.overrides } }));
  const common = ["--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"];
  // Resolve a fresh peer context; the copied ordinary lock intentionally has no SQL peers.
  await rm(lockPath);
  await pnpm(["install", "--lockfile-only", ...common], directory);
  const lockBytes = await readFile(lockPath);
  const lock = object(parse(lockBytes.toString("utf8")));
  assert.equal(lock.patchedDependencies, undefined, "The public SQL cohort is unpatched");
  const packages = object(lock.packages);
  const oldPackages = object(original.packages);
  assert.deepEqual(Object.keys(packages).sort(), [...new Set([...Object.keys(oldPackages), ...Object.keys(approved.packages)])].sort());
  for (const [key, value] of Object.entries(oldPackages)) assert.deepEqual(packages[key], value);
  for (const [key, integrity] of Object.entries(approved.packages))
    assert.deepEqual(object(object(packages[key]).resolution), { integrity });
  const oldSnapshots = object(original.snapshots);
  const snapshots = object(lock.snapshots);
  const priorLmu = Object.keys(oldSnapshots).find(key => key.startsWith("live-module-updates@file:"));
  assert.ok(priorLmu);
  const lmu = Object.keys(snapshots).filter(key => key.startsWith(priorLmu));
  assert.equal(lmu.length, 1);
  const lmuKey = lmu[0]!;
  const lmuSnapshot = object(snapshots[lmuKey]);
  // pnpm may represent optional peer edges separately from required dependencies.
  const requiredEdges = object(lmuSnapshot.dependencies ?? {});
  const optionalEdges = object(lmuSnapshot.optionalDependencies ?? {});
  assert.ok(Object.keys(requiredEdges).every(key => !(key in optionalEdges)), "No duplicate peer edges");
  const priorEdges = object(oldSnapshots[priorLmu]);
  assert.deepEqual({ ...requiredEdges, ...optionalEdges }, {
    ...object(priorEdges.dependencies ?? {}), ...object(priorEdges.optionalDependencies ?? {}),
    "@mikro-orm/core": "7.2.14", "@mikro-orm/postgresql": "7.2.14(@mikro-orm/core@7.2.14)",
  }, "Exact LMU SQL peer context: " + JSON.stringify({ key: lmuKey, snapshot: lmuSnapshot }));
  assert.deepEqual(Object.keys(snapshots).sort(), [...new Set([...Object.keys(oldSnapshots).filter(key => key !== priorLmu),
    lmuKey, ...Object.keys(approved.snapshots)])].sort());
  for (const [key, value] of Object.entries(oldSnapshots)) if (key !== priorLmu) assert.deepEqual(snapshots[key], value);
  for (const [key, value] of Object.entries(approved.snapshots)) assert.deepEqual(snapshots[key], value);
  await pnpm(["install", "--frozen-lockfile", ...common], directory);
  assert.deepEqual(await readFile(lockPath), lockBytes);
  const installed = JSON.parse(await readFile(join(directory, "node_modules/live-module-updates/package.json"), "utf8")) as { version: string };
  assert.equal(installed.version, titleLmuVersion);
  return { directory, lock: sha256(lockBytes), lmu: project.facts.lmu.sha256 };
}
