import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, readFile, realpath } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { execPath } from "node:process";
import { parse } from "yaml";
import { contractName } from "./author-project.ts";
import { runFile } from "./native-tools.ts";
import { projectKitProfile, projectLmuVersion, type ProjectKitEvidence } from "../../fixtures/packaged-artifact/project-kit-profile.ts";

import { titleKitProfile, titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

const runtimeNames = [contractName, "@extension-foundation/core", "@extension-foundation/node-artifact",
  "@extension-foundation/artifact-planner", "@get-modular/core", "@get-modular/assembly", "@get-modular/effect", "effect", "live-module-updates"] as const;

export interface ProjectKit {
  readonly directory: string;
  readonly facts: ProjectKitEvidence;
}

/** Normal project compiler: all library declarations resolve inside this installation. */
export async function checkInstalledProject(directory: string, profile: ProjectKitEvidence["profile"] = projectKitProfile) {
  const compiler = join(directory, "node_modules/typescript/bin/tsc");
  const installed = join(directory, "node_modules") + sep;
  assert.ok((await realpath(compiler)).startsWith(installed));
  const lmu = JSON.parse(await readFile(join(directory, "node_modules/live-module-updates/package.json"), "utf8")) as { version: string };
  assert.ok(profile === projectKitProfile || profile === titleKitProfile);
  assert.equal(lmu.version, profile === titleKitProfile ? titleLmuVersion : projectLmuVersion);
  const result = await runFile(execPath, [compiler, "--project", "tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const files = result.stdout.trim().split(/\r?\n/u);
  assert.ok(files.every(file => file.startsWith(directory + sep)), "Project compilation cannot fall back to parent or producer sources");
  for (const name of runtimeNames) assert.ok(files.some(file => file.startsWith(installed) &&
    file.includes(name.replaceAll("/", sep)) && file.endsWith(".d.ts")), "Missing installed declaration: " + name);
  const lock = await readFile(join(directory, "pnpm-lock.yaml"), "utf8");
  const manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8")) as { devDependencies?: Readonly<Record<string, string>> };
  assertProjectDependencies(lock, profile, manifest);
  return files;
}

/** The Title TEST packet selects one exact Conformance/Resources pair. */
export function assertProjectDependencies(lock: string, profile: ProjectKitEvidence["profile"],
  manifest: { readonly devDependencies?: Readonly<Record<string, string>> }): void {
  const titlePeers: Readonly<Record<string, string>> = {
    "@get-modular/conformance": "0.7.0",
    "@get-modular/resources": "0.3.0",
  };
  const parsed = parse(lock) as { readonly packages?: Readonly<Record<string, unknown>> } | null;
  const packageKeys = Object.keys(parsed?.packages ?? {});
  for (const [name, version] of Object.entries(titlePeers)) {
    const versions = packageKeys.filter(key => key.startsWith(name + "@"));
    if (profile === titleKitProfile) {
      assert.equal(manifest.devDependencies?.[name], version, "Unexpected Title dependency declaration: " + name);
      assert.deepEqual(versions, [name + "@" + version], "Unexpected Title dependency resolution: " + name);
    } else {
      assert.deepEqual(versions, [], "Unexpected selected dependency: " + name);
    }
  }
  for (const name of ["review-authoring-host", "candidate-admission", "@mikro-orm/core", "@mikro-orm/postgresql"])
    assert.ok(!packageKeys.some(key => key.startsWith(name + "@") || key.startsWith("@ef-qualification/" + name + "@")),
      "Unexpected selected dependency: " + name);
}

/** Copy the complete reviewed packet, excluding dependencies, build output and qualification state. */
export async function copyProjectKit(kit: ProjectKit, destination: string): Promise<void> {
  const files = [...Object.keys(kit.facts.sources), ...Object.keys(kit.facts.files), "project.json",
    ...Object.values(kit.facts.archives).map(archive => "archives/" + archive.file)];
  for (const file of files) {
    await mkdir(dirname(join(destination, file)), { recursive: true });
    await copyFile(join(kit.directory, file), join(destination, file), constants.COPYFILE_EXCL);
  }
}
