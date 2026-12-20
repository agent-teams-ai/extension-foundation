import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { arch, platform } from "node:process";
import { compile, pack, writeProject, type Pnpm } from "./author-project.ts";
import { createArtifactPublisher, type PublicationRegistry } from "./artifact-publication.ts";
import { sha256, type selectedTools } from "./native-tools.ts";
import { createPointContribution, matchPointContributions } from "@extension-foundation/core";
import { titleRulePoint, titleRuleBinding, headingPoint, headingBinding } from "../../fixtures/packaged-artifact/title-rule-contract.ts";
import { chainPoints } from "../../fixtures/packaged-artifact/title-rule-contract.ts";

export const thirdTitleRuleSource = 'export const check = title => /^\\[BUG\\]/u.test(title) && !/^\\[BUG\\] \\([^)]+\\)/u.test(title) ? "BUG title needs a component" : null;\n';
export const chainIds = ["test.review", "test.heading", "test.rule"] as const;
export const chainPublishers = ["publisher/review-test", "publisher/heading-test", "publisher/rule-test"] as const;

/** Independently signed OCI bundles, three ephemeral TEST publishers and three distinct keypairs. */
export async function publishTitleChain(directory: string, tools: Pick<Awaited<ReturnType<typeof selectedTools>>, "oras" | "cosign">,
  registry: PublicationRegistry) {
  const target = `node/${platform}/${arch}`;
  const sources = [
    'export const title = value => value; export const aggregate = checks => ({ review: title => checks.flatMap(check => check.check(title)) });\n',
    'export const heading = (api, rules) => ({ check: title => rules.flatMap(rule => { const finding = rule.check(api.title(title)); return finding === null ? [] : [finding]; }) });\n',
    thirdTitleRuleSource,
  ];
  const published = [];
  for (const [index, id] of chainIds.entries()) {
    const publisher = chainPublishers[index]!;
    const path = join(directory, `chain-publisher-${index}`);
    await mkdir(path);
    const ownerIndex = index - 1;
    const offer = index === 0 ? chainPoints.review : chainPoints.title;
    const requirement = index === 1 ? chainPoints.review : chainPoints.title;
    const manifest = JSON.stringify({ publisher, id, version: "1.0.0", target,
      requires: index === 0 ? [] : [{ id: chainIds[index - 1], range: "^1.0.0" }], host: [], peers: [], optional: [], provides: [], permissions: [],
      pointOffers: index === 2 ? [] : [offer],
      pointRequirements: index === 0 ? [] : [{ contributionId: index === 1 ? "test/heading-check" : "test/bug-component", owner: { kind: "plugin", publisher: chainPublishers[ownerIndex], id: chainIds[ownerIndex] },
        point: requirement.point, revision: requirement.revision, operation: "add", dataContract: requirement.dataContract,
        dataRevision: requirement.dataRevision, optional: false }],
    });
    const publisherApi = await createArtifactPublisher(path, tools, registry, publisher);
    const binding = { target, scope: "example/publishing", contract: id, revision: 1, loader: id + "-v1" };
    const annotations = Object.fromEntries(Object.entries(binding).map(([key, value]) => ["dev.extension-foundation." + key, String(value)]));
    const signed = await publisherApi.publish("chain", sources[index]!, annotations, undefined, JSON.stringify(index === 0 ? [] : [index === 1 ? createPointContribution(headingPoint, headingBinding, { id: "test/heading-check", payload: { kind: "heading-check" } }) : createPointContribution(titleRulePoint, titleRuleBinding, { id: "test/bug-component", payload: { label: "Component", message: "BUG title needs a component" } })]), manifest);
    published.push({ ...signed, expected: binding });
  }
  assert.equal(new Set(published.map(value => value.trustedPublisher.keyDigest)).size, 3);
  return published;
}

/** Standalone Published Language package: author receives types/validators, never Host implementation. */
export async function packTitleContract(repository: string, directory: string, pnpm: Pnpm) {
  await writeProject(directory, "@ef-qualification/title-rule-contract");
  await writeFile(join(directory, "index.ts"), await readFile(join(repository, "tests/fixtures/packaged-artifact/title-rule-contract.ts")));
  await compile(join(repository, "node_modules/typescript/bin/tsc"), directory, ["index.ts"], false);
  return pack(pnpm, directory, join(directory, "archive"));
}

/** Compile actual closed-profile WAT through RUN, then sign three compatible Wasm-target releases. */
export async function publishWasmTitleChain(directory: string, tools: Pick<Awaited<ReturnType<typeof selectedTools>>, "oras" | "cosign">,
  registry: PublicationRegistry, compileGuest: (source: string) => Promise<{ readonly bytes: Uint8Array; readonly digest: string }>,
  sources: readonly [string, string, string], version = "1.0.0") {
  const artifacts = [];
  const compiled = [];
  let replaceThird: ((source: string, version: string, metadata?: string) => Promise<{ readonly artifact: import("./artifact-publication.ts").SignedFixture; readonly moduleDigest: string }>) | undefined;
  for (const [index, id] of chainIds.entries()) {
    const path = join(directory, `wasm-chain-publisher-${index}`);
    await mkdir(path);
    const publisher = chainPublishers[index]!;
    const roleSource = sources[index]!;
    const guest = await compileGuest(roleSource);
    assert.equal(sha256(guest.bytes), guest.digest);
    const requirement = index === 1 ? chainPoints.review : chainPoints.title;
    const offer = index === 0 ? chainPoints.review : chainPoints.title;
    const releaseManifest = JSON.stringify({ publisher, id, version, target: "wasm32/extism-v1", requires: index === 0 ? [] : [{ id: chainIds[index - 1], range: "^1.0.0" }], host: [], peers: [], optional: [], provides: [], permissions: [],
      pointOffers: index === 2 ? [] : [offer], pointRequirements: index === 0 ? [] : [{
        contributionId: index === 1 ? "test/heading-check" : "test/bug-component", owner: { kind: "plugin", publisher: chainPublishers[index - 1], id: chainIds[index - 1] }, point: requirement.point,
        revision: requirement.revision, operation: "add", dataContract: requirement.dataContract, dataRevision: requirement.dataRevision, optional: false,
      }] });
    const contributions = JSON.stringify(index === 0 ? [] : [index === 1
      ? createPointContribution(headingPoint, headingBinding, { id: "test/heading-check", payload: { kind: "heading-check" } })
      : createPointContribution(titleRulePoint, titleRuleBinding, { id: "test/bug-component", payload: { label: "Component", message: "BUG title needs a component" } })]);
    const publisherApi = await createArtifactPublisher(path, tools, registry, publisher);
    const binding = { target: "wasm32/extism-v1", scope: "example/publishing", contract: "test/title-rule", revision: 1, loader: "extism-title-rule-test-v1" };
    artifacts.push(await publisherApi.publishWasm("chain", guest.bytes, {}, undefined, { releaseManifest, contributions, binding }));
    compiled.push({ id, moduleDigest: guest.digest, source: roleSource });
    if (index === 2) replaceThird = async (source, nextVersion, metadata) => {
      assert.match(nextVersion, /^1\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u);
      const nextContributions = metadata ?? contributions;
      assert.ok(Buffer.byteLength(nextContributions, "utf8") <= 65536);
      const declaration: unknown = JSON.parse(nextContributions);
      const admitted = matchPointContributions(declaration, [titleRulePoint]);
      assert.ok(admitted.ok && admitted.selected.length === 1 && admitted.omitted.length === 0 &&
        admitted.selected[0]?.id === "test/bug-component" && admitted.selected[0]?.required === true);
      const nextGuest = await compileGuest(source);
      assert.equal(sha256(nextGuest.bytes), nextGuest.digest);
      const nextManifest = JSON.stringify({ ...JSON.parse(releaseManifest), version: nextVersion });
      const artifact = await publisherApi.publishWasm("chain-next-" + nextVersion, nextGuest.bytes, {}, undefined,
        { releaseManifest: nextManifest, contributions: nextContributions, binding });
      return { artifact, moduleDigest: nextGuest.digest };
    };
  }
  assert.equal(new Set(artifacts.map(value => value.trustedPublisher.keyDigest)).size, 3);
  assert.ok(replaceThird);
  return { artifacts, compiled, replaceThird };
}
