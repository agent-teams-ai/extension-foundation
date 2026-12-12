import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { installCatalogConsumer } from "../catalog/install-consumer.ts";
import { contractName, type Pnpm } from "./author-project.ts";
import { sha256 } from "./native-tools.ts";
import { checkInstalledProject, type ProjectKit } from "./project-packet.ts";
import { projectKitProfile, projectLmuDigest, projectLmuVersion, type ProjectKitEvidence } from "../../fixtures/packaged-artifact/project-kit-profile.ts";

/** Explicit owner files only: the generated TEST Host and candidate-admission package are absent. */
const sourceFiles = ["project-contracts.ts", "project-selection.ts", "project-metadata.ts", "project-review-contract.ts",
  "project-authority.ts", "project-assembly.ts", "project-preparation.ts", "project-host.ts", "review-custody.ts", "native-resource.ts"] as const;
const packetFiles = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.json", "README.md", "LICENSE",
  "qualification/project-consumer.ts", "qualification/project-entry.ts", "qualification/project-controls.ts", "qualification/tsconfig.json"] as const;
/** Source packet with its own exact dependency cohort and cold, closed installation. */
export async function createProjectKit(input: {
  readonly repository: string; readonly directory: string; readonly pnpm: Pnpm;
  readonly archives: Readonly<Record<string, string>>;
}): Promise<ProjectKit> {
  const { repository, directory, pnpm } = input;
  await mkdir(join(directory, "src"), { recursive: true });
  await mkdir(join(directory, "archives"));
  const archives: Record<string, string> = {};
  const archiveFacts: Record<string, { file: string; digest: string }> = {};
  for (const [name, source] of Object.entries(input.archives)) {
    const file = basename(source);
    const destination = join(directory, "archives", file);
    await copyFile(source, destination, constants.COPYFILE_EXCL);
    archives[name] = destination;
    archiveFacts[name] = { file, digest: sha256(await readFile(destination)) };
  }
  assert.equal(archiveFacts["live-module-updates"]?.digest, "sha256:" + projectLmuDigest);
  for (const file of sourceFiles) {
    const source = file === "project-review-contract.ts" ? `export * from "${contractName}";\n`
      : await readFile(join(repository, "fixtures/composed-review-consumer", file), "utf8");
    assert.ok(!source.includes("../../") && !source.includes("@ef-qualification/candidate-admission"),
      "Editable project sources may depend only on their own files and installed public roots");
    await writeFile(join(directory, "src", file), source);
  }
  await writeFile(join(directory, "src", "index.ts"), ["project-contracts", "project-selection", "project-authority",
    "project-preparation", "project-host"].map(name => `export * from "./${name}.js";`).join("\n") + "\n");
  await installCatalogConsumer(repository, directory, archives, pnpm, false, join(directory, "cold-metadata"), projectKitProfile);
  const manifestPath = join(directory, "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as Record<string, unknown>;
  const root = JSON.parse(await readFile(join(repository, "package.json"), "utf8")) as { packageManager: string };
  await writeFile(manifestPath, JSON.stringify({ ...manifest, version: "0.0.0", packageManager: root.packageManager,
    engines: { node: "24.22.3 || 26.12.1" }, scripts: { check: "tsc --noEmit", build: "tsc" } }, null, 2) + "\n");
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: {
    target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
    strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, skipLibCheck: false,
    noEmitOnError: true, declaration: true, rootDir: "src", outDir: "dist",
  }, include: ["src/**/*.ts"] }, null, 2) + "\n");
  await copyFile(join(repository, "fixtures/composed-review-consumer/README.md"), join(directory, "README.md"));
  await copyFile(join(repository, "LICENSE"), join(directory, "LICENSE"));
  await mkdir(join(directory, "qualification"));
  await copyFile(join(repository, "tests/fixtures/packaged-artifact/project-consumer.ts"), join(directory, "qualification/project-consumer.ts"));
  const facade = await readFile(join(repository, "tests/fixtures/packaged-artifact/project-entry.ts"), "utf8");
  await writeFile(join(directory, "qualification/project-entry.ts"),
    facade.replaceAll('"../../../fixtures/composed-review-consumer/', '"../src/'));
  await copyFile(join(repository, "fixtures/composed-review-consumer/controls.ts"), join(directory, "qualification/project-controls.ts"));
  await writeFile(join(directory, "qualification/tsconfig.json"), JSON.stringify({ extends: "../tsconfig.json",
    compilerOptions: { rootDir: "..", outDir: "../qualification-output" }, include: [],
    files: ["project-consumer.ts", "project-entry.ts", "project-controls.ts"] }, null, 2) + "\n");
  const files = Object.fromEntries(await Promise.all(packetFiles.map(async file => [file, sha256(await readFile(join(directory, file)))])));
  const sources = Object.fromEntries(await Promise.all([...sourceFiles, "index.ts"].map(async file =>
    ["src/" + file, sha256(await readFile(join(directory, "src", file)))])));
  const facts: ProjectKitEvidence = { profile: projectKitProfile, lmu: { version: projectLmuVersion, sha256: "sha256:" + projectLmuDigest },
    sources, files, archives: archiveFacts, lock: files["pnpm-lock.yaml"]! };
  await writeFile(join(directory, "project.json"), JSON.stringify(facts, null, 2) + "\n");
  await checkInstalledProject(directory);
  return { directory, facts };
}

