import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, readFile, realpath } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { execPath } from "node:process";
import { contractName } from "./author-project.ts";
import { runFile } from "./native-tools.ts";
import { projectLmuVersion, type ProjectKitEvidence } from "../../fixtures/packaged-artifact/project-kit-profile.ts";

const runtimeNames = [contractName, "@extension-foundation/core", "@extension-foundation/node-artifact",
  "@extension-foundation/artifact-planner", "@get-modular/core", "@get-modular/assembly", "@get-modular/effect", "effect", "live-module-updates"] as const;

export interface ProjectKit {
  readonly directory: string;
  readonly facts: ProjectKitEvidence;
}

/** Normal project compiler: all library declarations resolve inside this installation. */
export async function checkInstalledProject(directory: string) {
  const compiler = join(directory, "node_modules/typescript/bin/tsc");
  const installed = join(directory, "node_modules") + sep;
  assert.ok((await realpath(compiler)).startsWith(installed));
  const lmu = JSON.parse(await readFile(join(directory, "node_modules/live-module-updates/package.json"), "utf8")) as { version: string };
  assert.equal(lmu.version, projectLmuVersion);
  const result = await runFile(execPath, [compiler, "--project", "tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const files = result.stdout.trim().split(/\r?\n/u);
  assert.ok(files.every(file => file.startsWith(directory + sep)), "Project compilation cannot fall back to parent or producer sources");
  for (const name of runtimeNames) assert.ok(files.some(file => file.startsWith(installed) &&
    file.includes(name.replaceAll("/", sep)) && file.endsWith(".d.ts")), "Missing installed declaration: " + name);
  const lock = await readFile(join(directory, "pnpm-lock.yaml"), "utf8");
  for (const forbidden of ["review-authoring-host", "candidate-admission", "@mikro-orm/core", "@mikro-orm/postgresql", "@get-modular/resources"])
    assert.ok(!lock.includes(forbidden + "@") && !lock.includes("  '" + forbidden + "@"), "Unexpected selected dependency: " + forbidden);
  return files;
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
