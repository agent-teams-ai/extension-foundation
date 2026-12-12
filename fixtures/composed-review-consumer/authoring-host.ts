import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readFile, realpath, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ArtifactNativeCommandError } from "@extension-foundation/node-artifact";
import { observeComposedReview } from "./index.js";
import { observeDisabledReviewRestart } from "./orderly-restart.js";
import { observeExternalAuthors } from "../../tests/fixtures/packaged-artifact/author-conformance-consumer.js";
import { ReviewContractCaseError, reviewCaseNames } from "../../tests/fixtures/packaged-artifact/review-conformance.js";
import { authoringHostName, authoringKitProfile, authoringLocalPeers, authoringRegistryPeers } from "../../tests/fixtures/packaged-artifact/authoring-kit-profile.js";

/** Private subprocess entry. Its inputs were serialized by the owning kit CLI. */
export async function runAuthoringHost(kitRoot: string, inputPath: string, resultPath: string, restarting = false) {
  assert.ok((await lstat(inputPath)).size <= 256 * 1024, "Host inputs exceed the private profile budget");
  const input = JSON.parse(await readFile(inputPath, "utf8")) as Parameters<typeof observeComposedReview>[0] & {
    readonly restartExpected: Parameters<typeof observeDisabledReviewRestart>[0]["expected"];
  };
  const root = await realpath(kitRoot);
  const installedEntries: Record<string, string> = {};
  for (const name of [authoringHostName, ...Object.keys(authoringLocalPeers), ...authoringRegistryPeers]) {
    const path = await realpath(fileURLToPath(import.meta.resolve(name)));
    assert.ok(path.startsWith(join(root, "node_modules") + sep), "The Host must execute only this relocated installed cohort");
    installedEntries[name] = relative(root, path);
  }
  let phase = restarting ? "restart" : "conformance";
  try {
    assert.equal(Object.hasOwn(globalThis, "efReviewWitness"), false, "Ordinary author qualification supplies no TEST witness");
    if (phase === "restart") {
      const restart = await observeDisabledReviewRestart({ checkpointPath: input.checkpointPath,
        stagingRoot: input.stagingRoot, expected: input.restartExpected });
      assert.equal(Object.hasOwn(globalThis, "efReviewWitness"), false);
      const checkpoint = "sha256:" + createHash("sha256").update(await readFile(input.checkpointPath)).digest("hex");
      await writeFile(resultPath, JSON.stringify({ status: "passed", profile: authoringKitProfile,
        processId: process.pid, restart, checkpoint, installedEntries }), { flag: "wx" });
      return;
    }
    const conformance = await observeExternalAuthors(input);
    phase = "lifecycle";
    const lifecycle = await observeComposedReview(input);
    assert.equal(Object.hasOwn(globalThis, "efReviewWitness"), false, "Host observations must not install an author hook");
    const checkpoint = "sha256:" + createHash("sha256").update(await readFile(input.checkpointPath)).digest("hex");
    const result = { status: "passed", profile: authoringKitProfile, processId: process.pid, conformance, lifecycle, checkpoint, installedEntries };
    await writeFile(resultPath, JSON.stringify(result), { flag: "wx" });
  } catch (error) {
    const native = error instanceof ArtifactNativeCommandError ? error
      : error instanceof assert.AssertionError && error.actual instanceof ArtifactNativeCommandError ? error.actual : undefined;
    const contractCase = error instanceof ReviewContractCaseError && reviewCaseNames.includes(error.contractCase)
      ? error.contractCase : undefined;
    await writeFile(resultPath, JSON.stringify({ status: "failed", profile: authoringKitProfile, phase,
      ...(contractCase === undefined ? {} : { contractCase }),
      ...(native === undefined ? {} : { native: { tag: "ef-installed-native-failure/v1",
        origin: error === native ? "direct" : "assertion-actual", phase: native.code, facts: native.facts } }) }), { flag: "wx" });
    throw error;
  }
}
