// Packs every released package into an empty directory and writes release.json.
// Runs after the build and runs no test.
//
//   node architecture/tooling/npm-release/pack.ts <empty-dir>
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { releasedPackages } from "../../checks/plugin-qualification/qualification-profile.ts";
import { buildManifest, fail, manifestFile, repositoryRoot, rootPath, serializeManifest } from "./release-manifest.ts";
import { publishedPackArguments } from "../../checks/plugin-qualification/core-peer.ts";

const executor = createProcessExecutor(createNodeProcessAdapter());

async function run(command: string, args: readonly string[]): Promise<string> {
  const result = await executor.run({ command, args, cwd: rootPath(repositoryRoot), timeoutMs: 660_000,
    strictUtf8: true, maxCaptureBytesTotal: 4 * 1024 * 1024 });
  if (result.exitCode !== 0 || result.signal !== null) fail(`${command} ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

async function main(): Promise<void> {
  const [target] = process.argv.slice(2);
  if (target === undefined) fail("usage: pack.ts <empty-dir>");
  const directory = resolve(target);
  await mkdir(directory, { recursive: true });
  if ((await readdir(directory)).length !== 0) fail("output directory must be empty");
  for (const selected of releasedPackages(repositoryRoot)) {
    await run("pnpm", ["--dir", selected.packageRoot, "pack", "--pack-destination", directory,
      ...publishedPackArguments]);
  }
  const source = (await run("git", ["rev-parse", "HEAD"])).trim();
  const manifest = await buildManifest(directory, source);
  await writeFile(join(directory, manifestFile), serializeManifest(manifest));
  console.log(manifest.packages.map(item => `${item.sha256}  ${item.file}`).join("\n"));
}

await main();
