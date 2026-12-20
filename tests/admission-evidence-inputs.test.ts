import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { digestSourceInputs, readSourceInputs, sha256 } from "../architecture/checks/admission-evidence/index.ts";
import { qualificationPackages, qualificationSourceInputs } from "../architecture/checks/admission-evidence/qualification-profile.ts";

test("closed source inventory includes real files and detects additions/content changes while excluding receipt-only docs", async () => {
  const root = await mkdtemp(join(tmpdir(), "ef-admission-inputs-"));
  try {
    await mkdir(join(root, "packages/core/src"), { recursive: true });
    await mkdir(join(root, "docs"));
    await writeFile(join(root, "packages/core/src/index.ts"), "export const answer = 42;\n");
    await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    const selection = { roots: ["packages/core/src"], files: ["pnpm-lock.yaml"] };
    const before = await readSourceInputs(root, selection);
    assert.deepEqual(before, [
      { path: "packages/core/src/index.ts", sha256: sha256("export const answer = 42;\n") },
      { path: "pnpm-lock.yaml", sha256: sha256("lockfileVersion: '9.0'\n") },
    ]);
    await writeFile(join(root, "docs/receipt.json"), '{"observedRun":107}');
    assert.equal(digestSourceInputs(await readSourceInputs(root, selection)), digestSourceInputs(before));
    await writeFile(join(root, "packages/core/src/extra.ts"), "export const extra = 1;\n");
    const added = await readSourceInputs(root, selection);
    assert.equal(added.length, 3);
    assert.notEqual(digestSourceInputs(added), digestSourceInputs(before));
    await writeFile(join(root, "pnpm-lock.yaml"), "changed toolchain closure\n");
    assert.notEqual(digestSourceInputs(await readSourceInputs(root, selection)), digestSourceInputs(added));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("qualification evidence binds package, Rust build and installed consumer inputs", async () => {
  const root = await mkdtemp(join(tmpdir(), "ef-qualification-inputs-"));
  try {
    for (const path of qualificationSourceInputs.roots) {
      await mkdir(join(root, path), { recursive: true });
    }
    for (const path of qualificationSourceInputs.files) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), "unchanged qualification input\n");
    }
    const original = "qualified package input\n";
    const paths = ["fixtures/qualification-toy-package/index.js", "fixtures/qualification-toy-package/index.d.ts",
      "fixtures/qualification-toy-package/package.json", "packages/catalog/src/index.ts", "packages/node-catalog/src/index.ts",
      "packages/artifact-planner/solver/src/lib.rs", "packages/artifact-planner/solver/Cargo.lock",
      "packages/artifact-planner/solver/LICENSE.pubgrub", "packages/artifact-planner/tooling/build.ts",
      "fixtures/pubgrub-wasm-spike/ts/qualify.ts", "fixtures/pubgrub-wasm-spike/package.json",
      "pnpm-lock.yaml", "pnpm-workspace.yaml", "fixtures/packaged-browser/package.json",
      "fixtures/packaged-browser/cohort.json", "fixtures/packaged-browser/profile.ts",
      "fixtures/extism-title-profile/Cargo.lock", "fixtures/extism-title-profile/profile.ts",
      "fixtures/extism-title-profile/src/runtime.rs"];
    for (const path of paths) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), original);
    }
    const planner = qualificationPackages.find(value => value.packageId === "extension.artifact-planner");
    assert.ok(planner);
    const core = qualificationPackages.find(value => value.packageId === "extension.core");
    assert.ok(core);
    // The real joined browser fixture remains in both proof subjects after
    // moving out of the root tests package.
    for (const path of core.conformanceInputs.roots) await mkdir(join(root, path), { recursive: true });
    for (const path of core.conformanceInputs.files) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      if (!paths.includes(path)) await writeFile(join(root, path), original);
    }
    const nodeArtifact = qualificationPackages.find(value => value.packageId === "extension.node-artifact");
    assert.ok(nodeArtifact);
    for (const path of nodeArtifact.conformanceInputs.roots) await mkdir(join(root, path), { recursive: true });
    for (const path of nodeArtifact.conformanceInputs.files) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), original);
    }
    const artifactInputs = digestSourceInputs(await readSourceInputs(root, nodeArtifact.conformanceInputs));
    const coreInputs = digestSourceInputs(await readSourceInputs(root, core.conformanceInputs));
    const plannerInputs = digestSourceInputs(await readSourceInputs(root, planner.conformanceInputs));
    const provedInputs = digestSourceInputs(await readSourceInputs(root, qualificationSourceInputs));
    for (const path of paths) {
      await writeFile(join(root, path), "changed package input\n");
      assert.notEqual(digestSourceInputs(await readSourceInputs(root, qualificationSourceInputs)), provedInputs,
        `${path} changes must invalidate the previously qualified source digest`);
      if (path === "pnpm-lock.yaml" || path === "pnpm-workspace.yaml" || path === "fixtures/pubgrub-wasm-spike/package.json" || path.startsWith("fixtures/packaged-browser/")) {
        assert.notEqual(digestSourceInputs(await readSourceInputs(root, planner.conformanceInputs)), plannerInputs,
          `${path} changes must invalidate the planner's installed-consumer proof`);
      }
      if (path.startsWith("fixtures/extism-title-profile/")) {
        assert.notEqual(digestSourceInputs(await readSourceInputs(root, nodeArtifact.conformanceInputs)), artifactInputs,
          `${path} changes must invalidate the artifact's native title-runtime proof`);
      }
      if (path.startsWith("fixtures/packaged-browser/")) {
        assert.notEqual(digestSourceInputs(await readSourceInputs(root, core.conformanceInputs)), coreInputs,
          `${path} changes must invalidate the core's installed-browser proof`);
      }
      await writeFile(join(root, path), original);
    }
    assert.equal(digestSourceInputs(await readSourceInputs(root, qualificationSourceInputs)), provedInputs);
    await writeFile(join(root, "packages/artifact-planner/tooling/extra.ts"), "new build input\n");
    assert.notEqual(digestSourceInputs(await readSourceInputs(root, qualificationSourceInputs)), provedInputs,
      "new build source files must invalidate the previously qualified source digest");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("inventory refuses traversal, absent sources, overlap and source symlinks", async () => {
  const root = await mkdtemp(join(tmpdir(), "ef-admission-inputs-"));
  const outside = await mkdtemp(join(tmpdir(), "ef-admission-outside-"));
  try {
    await mkdir(join(root, "src"));
    await writeFile(join(root, "src/index.ts"), "inside");
    await writeFile(join(outside, "private.ts"), "outside");
    await assert.rejects(() => readSourceInputs(root, { roots: [], files: ["../private.ts"] }), /E-PATH/u);
    await assert.rejects(() => readSourceInputs(root, { roots: [], files: ["missing.ts"] }), /ENOENT/u);
    await assert.rejects(() => readSourceInputs(root, { roots: ["src"], files: ["src/index.ts"] }), /overlap/u);
    await symlink(outside, join(root, "linked"), process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(() => readSourceInputs(root, { roots: [], files: ["linked/private.ts"] }), /symlink/u);
    await assert.rejects(() => readSourceInputs(root, { roots: ["linked"], files: [] }), /symlink/u);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("all catalog and artifact proofs bind both ProjectKitEvidence type leaves", async () => {
  const leaves = ["tests/fixtures/packaged-artifact/project-kit-profile.ts", "tests/fixtures/packaged-artifact/title-kit-profile.ts"];
  for (const id of ["extension.catalog", "extension.node-catalog", "extension.node-artifact"]) {
    const profile = qualificationPackages.find(value => value.packageId === id);
    assert.ok(profile);
    const root = await mkdtemp(join(tmpdir(), "ef-profile-inputs-"));
    try {
      for (const path of profile.conformanceInputs.roots) await mkdir(join(root, path), { recursive: true });
      for (const path of [...profile.conformanceInputs.files, ...leaves]) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), "original type leaf\n");
      }
      const initial = digestSourceInputs(await readSourceInputs(root, profile.conformanceInputs));
      for (const leaf of leaves) {
        await writeFile(join(root, leaf), "changed type contract\n");
        assert.notEqual(digestSourceInputs(await readSourceInputs(root, profile.conformanceInputs)), initial,
          id + " must reject evidence after its type closure changes: " + leaf);
        await writeFile(join(root, leaf), "original type leaf\n");
      }
    } finally { await rm(root, { recursive: true, force: true }); }
  }
});
