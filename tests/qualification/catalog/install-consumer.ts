import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { parse, stringify } from "yaml";
import { authoringFixturePeers, authoringFoundationPeers, authoringHostName, authoringKitProfile, authoringRegistryPeers } from "../../fixtures/packaged-artifact/authoring-kit-profile.ts";
import { qualifiedPackageVersion } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";
import { projectKitProfile, projectLmuVersion } from "../../fixtures/packaged-artifact/project-kit-profile.ts";

import { titleKitProfile, titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";
import { assertCorePeer, throughCore } from "../../../architecture/checks/plugin-qualification/core-peer.ts";

const object = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
const snapshotContent = (value: unknown): Record<string, unknown> => {
  const { optional: _optional, ...content } = object(value);
  return content; // Dependency edges are exact; direct TEST tools need not be optional.
};

/** The native production adapter does not select its optional TEST-only conformance peer. */
export function effectPeerProfile(reviewed: {
  readonly packages: Record<string, unknown>;
  readonly snapshots: Record<string, unknown>;
  readonly tools: Record<string, unknown>;
}, testing: boolean): { readonly version: string; readonly snapshot: Record<string, unknown> } {
  const effect = "@get-modular/effect";
  const conformance = "@get-modular/conformance";
  const version = object(reviewed.tools[effect]).version;
  const testVersion = object(reviewed.tools[conformance]).version;
  assert.ok(typeof version === "string" && typeof testVersion === "string");
  const peer = `(${conformance}@${testVersion})`;
  assert.equal(version.split(peer).length, 2, "The reviewed native TEST peer has one exact context");
  const identity = effect + "@" + version.split("(")[0];
  assert.deepEqual(object(object(reviewed.packages[identity]).peerDependenciesMeta)[conformance], { optional: true },
    "Only the reviewed optional native testing peer may be projected");
  const snapshot = object(reviewed.snapshots[effect + "@" + version]);
  assert.deepEqual(snapshot.optionalDependencies, { [conformance]: testVersion },
    "The native testing peer is the only reviewed optional edge");
  if (testing) {
    return { version, snapshot };
  }
  const { optionalDependencies: _testing, ...production } = snapshot;
  return { version: version.replace(peer, ""), snapshot: production };
}

type RetainedLmuVersion = "0.2.0" | typeof projectLmuVersion | typeof titleLmuVersion;

/** Lockfile peers reflect the closed TEST overrides applied to the verified archive. */
export function assertRetainedLmuPeerProjection(value: unknown, version: RetainedLmuVersion): void {
  const archive = object(value);
  const databaseVersion = version === titleLmuVersion ? "7.2.14" : "7.2.13";
  const resources = version === titleLmuVersion ? "0.3.0" : "^0.2.2";
  const expected = version === "0.2.0"
    ? { "@get-modular/resources": resources }
    : { "@get-modular/resources": resources, "@mikro-orm/core": databaseVersion, "@mikro-orm/postgresql": databaseVersion };
  assert.deepEqual(archive.peerDependencies, expected);
  assert.deepEqual(archive.peerDependenciesMeta,
    Object.fromEntries(Object.keys(expected).map(peer => [peer, { optional: true }])));
}

async function assertRetainedLmu(repository: string, archive: string, version: RetainedLmuVersion): Promise<string> {
  const provenance = object(JSON.parse(await readFile(join(repository,
    "tests/fixtures/packaged-artifact/vendor", version === titleLmuVersion ? "lmu-title-0.6.0-provenance.json" : version === projectLmuVersion
      ? "lmu-project-provenance.json" : "lmu-provenance.json"), "utf8")));
  assert.equal(provenance.package, "live-module-updates");
  assert.equal(provenance.version, version);
  const bytes = await readFile(archive);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), provenance.sha256,
    "The LMU archive must be the retained owner-approved artifact");
  const integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
  assert.equal(integrity, provenance.integrity,
    "The LMU archive must match its retained installation integrity");
  return integrity;
}

/**
 * An offline install of a project that depends on the core archive: the one registry dependency of core is put
 * into the store first, and the resolved bytes must be the reviewed ones.
 */
export async function installOfflineWithCore(
  repository: string, directory: string, pnpm: (args: readonly string[], cwd: string) => Promise<void>,
): Promise<void> {
  const approved = object(parse(await readFile(join(repository, "pnpm-lock.yaml"), "utf8")));
  const version = object(object(object(object(approved.importers)["packages/core"]).dependencies).typebox).version;
  assert.equal(typeof version, "string");
  const key = "typebox@" + String(version);
  await pnpm(["store", "add", key], directory);
  await pnpm(["install", "--lockfile-only", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
  const lock = object(parse(await readFile(join(directory, "pnpm-lock.yaml"), "utf8")));
  assert.deepEqual(object(object(lock.packages)[key]).resolution, object(object(approved.packages)[key]).resolution,
    "Unreviewed registry bytes: " + key);
  await pnpm(["install", "--frozen-lockfile", "--offline", "--ignore-scripts", "--ignore-pnpmfile"], directory);
}

/** Cold metadata resolution followed by exact reviewed bytes and dependency edges. */
export async function installCatalogConsumer(
  repository: string, directory: string, archives: Readonly<Record<string, string>>,
  pnpm: (args: readonly string[], cwd: string) => Promise<void>, withTufTests: boolean,
  cacheDirectory = join(directory, "cold-metadata"),
  developmentProfile?: typeof authoringKitProfile | typeof projectKitProfile | typeof titleKitProfile,
  qualification?: { readonly titleConformance: true },
): Promise<void> {
  if (archives["@extension-foundation/artifact-planner"] !== undefined) {
    assert.ok(archives["@extension-foundation/core"], "Planner qualification requires the exact packed Core guard dependency");
  }
  const approved = object(parse(await readFile(join(repository, "pnpm-lock.yaml"), "utf8")));
  const approvedPackages = object(approved.packages);
  const approvedSnapshots = object(approved.snapshots);
  const root = object(object(approved.importers)["."]);
  const rootTools = object(root.devDependencies);
  const selected = new Set<string>();
  const roots: Record<string, string> = {};
  const pending: string[] = [];
  const tools = withTufTests ? ["@tufjs/canonical-json", "@tufjs/models", "node-or-bun", "@types/node"] : [];
  const lmuArchive = archives["live-module-updates"];
  const title = developmentProfile === titleKitProfile;
  const project = developmentProfile === projectKitProfile || title;
  assert.ok(qualification === undefined || title, "Title conformance belongs only to its explicit TEST project profile");
  const lmuVersion = title ? titleLmuVersion : project ? projectLmuVersion : "0.2.0";
  const retainedLmuIntegrity = lmuArchive === undefined ? undefined : await assertRetainedLmu(repository, lmuArchive, lmuVersion);
  if (lmuArchive !== undefined) {
    for (const name of ["@ef-qualification/document-review-contract", "@extension-foundation/core",
      "@extension-foundation/node-artifact"]) {
      assert.ok(archives[name], "The composed Host supplies its exact archive: " + name);
    }
    tools.push("@get-modular/core", "@get-modular/assembly", "@get-modular/effect", "effect", "@types/node");
  }
  if (developmentProfile === authoringKitProfile) {
    assert.ok(lmuArchive && archives[authoringHostName], "The authoring kit needs its exact retained LMU and generated TEST Host archives");
    tools.push("typescript", "esbuild", "node-or-bun", "yaml");
  }
  if (project) {
    assert.ok(lmuArchive && archives["@extension-foundation/artifact-planner"]);
    assert.ok(!archives[authoringHostName] && !archives["@ef-qualification/candidate-admission"],
      "The editable project has no compiled TEST Host or admission dependency");
    tools.push("typescript");
    if (qualification?.titleConformance === true) tools.push("node-or-bun", "@get-modular/conformance", "@get-modular/resources");
  }
  if (archives["@extension-foundation/node-catalog"]) {
    tools.push("tuf-js");
    if (!tools.includes("@types/node")) tools.push("@types/node");
  }
  const consumerSnapshots = { ...approvedSnapshots };
  const effectProfile = tools.includes("@get-modular/effect")
    ? effectPeerProfile({ packages: approvedPackages, snapshots: approvedSnapshots, tools: rootTools }, qualification?.titleConformance === true)
    : undefined;
  if (effectProfile !== undefined) {
    consumerSnapshots["@get-modular/effect@" + effectProfile.version] = effectProfile.snapshot;
  }
  const toolVersion = (name: string): string => {
    if (name === "@get-modular/effect" && effectProfile !== undefined) {
      return effectProfile.version;
    }
    const version = object(rootTools[name]).version;
    assert.ok(typeof version === "string");
    return version;
  };
  if (tools.length) {
    for (const name of new Set(tools)) {
      const version = toolVersion(name);
      roots[name] = version.split("(")[0]!;
      pending.push(name + "@" + version);
    }
  }
  if (archives["@extension-foundation/core"]) {
    const core = object(object(approved.importers)["packages/core"]);
    const typebox = object(object(core.dependencies).typebox).version;
    assert.equal(typeof typebox, "string");
    pending.push("typebox@" + typebox);
  }
  if (archives["@extension-foundation/node-artifact"]) {
    const artifact = object(object(approved.importers)["packages/node-artifact"]);
    const lexer = object(object(artifact.dependencies)["es-module-lexer"]).version;
    assert.equal(typeof lexer, "string");
    pending.push("es-module-lexer@" + lexer);
  }
  if (archives["@extension-foundation/artifact-planner"]) {
    const planner = object(object(approved.importers)["packages/artifact-planner"]);
    const semver = object(object(planner.dependencies).semver).version;
    assert.equal(typeof semver, "string");
    pending.push("semver@" + semver);
  }
  while (pending.length) {
    const key = pending.pop()!;
    if (selected.has(key)) continue;
    const snapshot = object(consumerSnapshots[key]);
    selected.add(key);
    for (const edges of [snapshot.dependencies, snapshot.optionalDependencies]) {
      if (edges === undefined) continue;
      for (const [name, version] of Object.entries(object(edges))) {
        assert.equal(typeof version, "string");
        pending.push(name + "@" + version);
      }
    }
  }
  const overrides: Record<string, string> = {};
  for (const key of selected) {
    const identity = key.split("(")[0]!;
    const index = identity.lastIndexOf("@");
    const name = identity.slice(0, index);
    const version = identity.slice(index + 1);
    assert.ok(overrides[name] === undefined || overrides[name] === version, "The selected TEST closure has one reviewed version per package");
    overrides[name] = version;
  }
  if (overrides["supports-color"]) roots["supports-color"] = overrides["supports-color"];
  const local: Record<string, string> = {};
  for (const [name, path] of Object.entries(archives)) {
    if (developmentProfile === authoringKitProfile || project) {
      const root = await realpath(directory);
      const canonical = await realpath(path);
      assert.ok(canonical.startsWith(join(root, "archives") + sep), "Authoring kit archives must remain inside its own archive directory");
      const member = relative(directory, path).split(sep).join("/");
      assert.match(member, /^archives\/[a-z0-9.-]+\.tgz$/u, "The kit has a closed relocatable archive layout");
      local[name] = "file:" + member;
    } else local[name] = "file:" + path;
  }
  const runtime = { ...local };
  const development = { ...roots };
  if (project) for (const name of authoringRegistryPeers) {
    assert.ok(development[name]);
    runtime[name] = development[name];
    delete development[name];
  }
  await writeFile(join(directory, "package.json"), JSON.stringify({ name: project ? "my-plugin-host" : "independent-catalog-consumer", private: true,
    type: "module", dependencies: runtime, devDependencies: development }, null, 2));
  // Qualify the supplied archives, not whatever the registry serves. Bind their
  // dependencies to the same archives instead of contacting npm for them.
  await writeFile(join(directory, "pnpm-workspace.yaml"), stringify({ packages: [], overrides: { ...overrides, ...local } }));
  const cache = cacheDirectory;
  await mkdir(cache);
  assert.deepEqual(await readdir(cache), []);
  const common = ["--cache-dir", cache, "--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"];
  await pnpm(["install", "--lockfile-only", ...common], directory);
  const lock = object(parse(await readFile(join(directory, "pnpm-lock.yaml"), "utf8")));
  const packages = object(lock.packages);
  const snapshots = object(lock.snapshots);
  const registryKeys = new Set([...selected].map(key => key.split("(")[0]!));
  const archiveKeys = new Map<string, string>();
  for (const [name, path] of Object.entries(archives)) {
    const keys = Object.keys(packages).filter(key => key.startsWith(name + "@file:"));
    assert.equal(keys.length, 1);
    const key = keys[0]!;
    archiveKeys.set(name, key);
    assert.equal(object(object(packages[key]).resolution).integrity,
      "sha512-" + createHash("sha512").update(await readFile(path)).digest("base64"));
  }
  assert.deepEqual(Object.keys(packages).sort(), [...registryKeys, ...archiveKeys.values()].sort(), "No undeclared registry package enters the consumer");
  for (const key of registryKeys) {
    assert.deepEqual(object(packages[key]).resolution, object(approvedPackages[key]).resolution, "Unreviewed registry bytes: " + key);
  }
  const localSnapshotKeys: string[] = [];
  for (const [name, key] of archiveKeys) {
    const matches = Object.keys(snapshots).filter(item => item === key || item.startsWith(key + "("));
    assert.equal(matches.length, 1);
    const resolved = matches[0]!;
    localSnapshotKeys.push(resolved);
    if (["@extension-foundation/catalog", "@ef-qualification/document-review-contract"].includes(name)) {
      assert.deepEqual(snapshots[resolved], {});
    } else if (name === "@extension-foundation/core") {
      const typebox = [...selected].find(item => item.startsWith("typebox@"));
      assert.ok(typebox);
      assert.deepEqual(snapshots[resolved], { dependencies: { typebox: typebox.slice("typebox@".length) } });
      assertCorePeer(object(packages[key]));
    }
    else if (name === "@extension-foundation/node-catalog") {
      const dependency = object(object(snapshots[resolved]).dependencies);
      assert.deepEqual(Object.keys(dependency).sort(), ["@extension-foundation/catalog", "tuf-js"]);
      assert.equal(dependency["@extension-foundation/catalog"], archiveKeys.get("@extension-foundation/catalog")?.slice("@extension-foundation/catalog@".length));
      assert.equal("tuf-js@" + dependency["tuf-js"], [...selected].find(item => item.startsWith("tuf-js@")));
    } else if (name === "@extension-foundation/node-artifact") {
      const lexer = [...selected].find(item => item.startsWith("es-module-lexer@"));
      assert.ok(lexer);
      assert.deepEqual(snapshots[resolved], { dependencies: { "es-module-lexer": lexer.slice("es-module-lexer@".length) } });
    } else if (name === "@extension-foundation/artifact-planner") {
      const semver = [...selected].find(item => item.startsWith("semver@"));
      assert.ok(semver);
      assert.deepEqual(snapshots[resolved], { dependencies: {
        "@extension-foundation/core": archiveKeys.get("@extension-foundation/core")?.slice("@extension-foundation/core@".length),
        semver: semver.slice("semver@".length),
      }, ...throughCore });
    } else if (name === "live-module-updates") {
      assert.equal(object(object(packages[key]).resolution).integrity, retainedLmuIntegrity,
        "The resolved LMU archive must retain the preflight-approved bytes");
      assert.equal(object(packages[key]).version, lmuVersion);
      assertRetainedLmuPeerProjection(packages[key], lmuVersion);
      assert.deepEqual(snapshots[resolved], title
        ? { optionalDependencies: { "@get-modular/resources": String(object(rootTools["@get-modular/resources"]).version) } }
        : {}, "Only the explicit Title TEST cohort selects the Resources peer");
    } else if (name === "@ef-qualification/candidate-admission") {
      const peers = ["@ef-qualification/document-review-contract", "@extension-foundation/core"];
      assert.deepEqual(object(packages[key]).peerDependencies, { "@ef-qualification/document-review-contract": "0.0.0",
        "@extension-foundation/core": qualifiedPackageVersion("packages/core") });
      assert.notEqual(resolved, key, "The TEST adapter retains its exact installed peer context");
      const dependencies = Object.fromEntries(peers.map(peer => {
        const selected = archiveKeys.get(peer);
        assert.ok(selected, "The outer Host supplies the exact peer archive: " + peer);
        return [peer, selected.slice(peer.length + 1)];
      }));
      assert.deepEqual(snapshots[resolved], { dependencies });
    } else if (name === authoringHostName && developmentProfile === authoringKitProfile) {
      const peers = { ...authoringFixturePeers,
        ...Object.fromEntries(authoringFoundationPeers.map(peer => [peer, qualifiedPackageVersion(`packages/${peer.slice("@extension-foundation/".length)}`)])),
        ...Object.fromEntries(authoringRegistryPeers.map(peer => [peer, roots[peer]])) };
      assert.equal(object(packages[key]).version, "0.0.0");
      assert.deepEqual(object(packages[key]).peerDependencies, peers, "The generated TEST Host keeps its exact outer development cohort");
      const dependencies: Record<string, string> = {};
      for (const peer of Object.keys(peers)) {
        const localKey = archiveKeys.get(peer);
        if (localKey !== undefined) {
          const contexts = Object.keys(snapshots).filter(snapshot => snapshot === localKey || snapshot.startsWith(localKey + "("));
          assert.equal(contexts.length, 1);
          dependencies[peer] = contexts[0]!.slice(peer.length + 1);
        } else dependencies[peer] = toolVersion(peer);
      }
      assert.deepEqual(snapshots[resolved], { dependencies });
    } else assert.fail("Unadmitted local archive: " + name);
  }
  assert.deepEqual(Object.keys(snapshots).sort(), [...selected, ...localSnapshotKeys].sort(), "The entire installed graph is closed");
  for (const key of selected) assert.deepEqual(snapshotContent(snapshots[key]), snapshotContent(consumerSnapshots[key]), "Unreviewed dependency edges: " + key);
  await pnpm(["install", "--frozen-lockfile", "--offline", ...common], directory);
}
