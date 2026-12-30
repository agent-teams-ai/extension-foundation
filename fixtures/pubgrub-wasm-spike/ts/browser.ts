import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";
import type { OmittedPointContribution } from "@extension-foundation/core";
import type { PortableBrowserConsumer } from "./portable-consumer.ts";
import type { DurableBrowserConsumer } from "./durable-browser-consumer.ts";
import { observeDurableBrowser } from "./durable-browser-driver.ts";

export async function qualifyBrowser(root: string, consumer: string, portable: PortableBrowserConsumer, durable: DurableBrowserConsumer): Promise<object> {
  const packagePath = join(consumer, "node_modules/@extension-foundation/artifact-planner/dist");
  for (const [entry, filename, invoke] of [["packed-browser", "consumer.js", "runBrowser"], ["worker-browser", "worker.js", "attachWorker"]] as const) {
    const contents = [
      'const savedCompile = WebAssembly.compile; const savedFetch = globalThis.fetch;',
      'Object.defineProperty(WebAssembly, "compile", { configurable: true, writable: true, value: () => { throw new Error("import-compiled-wasm"); } });',
      'globalThis.fetch = () => { throw new Error("import-started-network"); };',
      'const api = await import("@extension-foundation/artifact-planner");',
      'Object.defineProperty(WebAssembly, "compile", { configurable: true, writable: true, value: savedCompile });',
      'globalThis.fetch = savedFetch;',
      'if (JSON.stringify(Object.keys(api).sort()) !== JSON.stringify(["affectedChain", "artifactPlannerPolicy", "createArtifactPlanner", "readReleaseManifest", "releaseFrom", "releaseManifest"])) throw new Error("unexpected-root-export");',
      'import { ' + invoke + ' } from ' + JSON.stringify(join(root, "ts", entry + ".ts")) + ';',
      'await ' + invoke + '(api);',
      "",
    ].join("\n");
    await build({ absWorkingDir: consumer, stdin: { contents, resolveDir: consumer, sourcefile: entry + "-bootstrap.ts", loader: "ts" }, outfile: join(consumer, filename),
      bundle: true, format: "esm", platform: "browser", target: "es2024" });
  }
  const portableFixture = join(root, "ts/portable-browser.ts");
  const portableBootstrap = [
    'import { attachPortableHost } from ' + JSON.stringify(portableFixture) + ';',
    'const savedFetch = globalThis.fetch; const savedCompile = WebAssembly.compile;',
    'try {',
    '  globalThis.fetch = () => { throw new Error("portable-import-started-network"); };',
    '  WebAssembly.compile = () => { throw new Error("portable-import-compiled-wasm"); };',
    '  const core = await import("@extension-foundation/core");',
    '  const catalog = await import("@extension-foundation/catalog");',
    '  const run = await import("@extension-foundation/core/run");',
    '  if (JSON.stringify(Object.keys(run).sort()) !== JSON.stringify(["CallError", "canonicalJson", "createContext", "createViewContext", "mayCall", "outerInputOf", "runLogic"])) throw new Error("portable-core-run-changed");',
    '  if (JSON.stringify(Object.keys(core).sort()) !== JSON.stringify(["CallError", "attempt", "canonicalJson", "checkPackageContents", "collectionContract", "collectionOutput", "collectionShape", "commands", "compareSchemas", "contributionLimits", "contributionsForBinding", "createPackageEntryGate", "createPointContribution", "dataPlan", "defineCapability", "defineCollect", "defineEvent", "defineItem", "defineLogic", "defineNeeds", "defineObject", "defineOperation", "definePlugin", "definePoint", "defineReadableState", "defineSettings", "defineSettingsContract", "defineState", "defineStep", "describeCapability", "describePlugin", "http", "isBadPackagePath", "isContributionOperation", "isDescribed", "isExportName", "isListed", "isPluginId", "isPublicSettingSchema", "isSegment", "isVersion", "limitCovers", "listed", "manifestSchema", "manifestText", "matchPointContributions", "matchesCollectionTarget", "menuAction", "notify", "olderValue", "operationShape", "packageDigest", "packageLayout", "packageLimits", "page", "panel", "pluginPackageName", "readManifest", "schedule", "schemaWords", "secret", "setting", "settingsSection", "snapshotMetadata", "spot", "stateMapping", "tab", "widget", "withoutTexts"])) throw new Error("portable-core-root-changed");',
    '  if (JSON.stringify(Object.keys(catalog).sort()) !== JSON.stringify(["CatalogRefusal", "assertCatalogCandidateCaptures", "assertCatalogSource", "catalogByteLimit", "catalogTarget", "createCatalogRouter", "parseCatalogSnapshot", "resolveCatalogCandidates", "resolveCatalogRelease", "selectCatalogRelease"])) throw new Error("portable-catalog-root-changed");',
    '  globalThis.fetch = savedFetch; WebAssembly.compile = savedCompile;',
    '  await attachPortableHost(core, catalog);',
    '} catch (cause) { window.__efPortableError = cause instanceof Error ? cause.stack ?? cause.message : String(cause); }',
    'finally { globalThis.fetch = savedFetch; WebAssembly.compile = savedCompile; }',
    "",
  ].join("\n");
  const portableBundle = await build({ absWorkingDir: portable.directory,
    stdin: { contents: portableBootstrap, resolveDir: portable.directory, sourcefile: "portable-bootstrap.ts", loader: "ts" },
    outfile: join(portable.directory, "portable.js"), bundle: true, format: "esm", platform: "browser", target: "es2024", metafile: true });
  const inputs = Object.keys(portableBundle.metafile.inputs).map(path => resolve(portable.directory, path));
  for (const name of ["core", "catalog"]) {
    assert.ok(inputs.includes(join(portable.directory, "node_modules/@extension-foundation", name, "dist/index.js")), "Browser must bundle each installed public root");
  }
  assert.ok(inputs.every(path => path.startsWith(portable.directory + sep) || path === portableFixture), "Browser cannot bundle checkout implementation sources");
  const portableButtonIds = ["prepare-valid", "prepare-required", "prepare-optional-invalid", "prepare-optional-operation", "prepare-expired",
    "prepare-wrong-authority", "apply", "revoke", "dispose"];
  const portableButtons = portableButtonIds.map(id => '<button id="' + id + '">' + id + '</button>').join("");
  const files = new Map<string, { readonly type: string; readonly bytes: string | Uint8Array }>([
    ["/", { type: "text/html", bytes: '<!doctype html><meta charset="utf-8"><script type="module" src="/consumer.js"></script>' }],
    ["/consumer.js", { type: "text/javascript", bytes: await readFile(join(consumer, "consumer.js")) }],
    ["/worker.js", { type: "text/javascript", bytes: await readFile(join(consumer, "worker.js")) }],
    ["/solver.wasm", { type: "application/wasm", bytes: await readFile(join(packagePath, "solver.wasm")) }],
    ["/portable", { type: "text/html", bytes: '<!doctype html><meta charset="utf-8"><title>Installed portable contracts</title>' +
      '<h1 id="heading">No contribution applied</h1><output id="status">idle</output>' + portableButtons + '<script type="module" src="/portable.js"></script>' }],
    ["/portable.js", { type: "text/javascript", bytes: await readFile(join(portable.directory, "portable.js")) }],
    ["/durable", { type: "text/html", bytes: '<!doctype html><meta charset="utf-8"><title>Durable portable plugin</title><body><script type="module" src="/durable.js"></script>' }],
    ["/durable.js", { type: "text/javascript", bytes: await readFile(join(durable.directory, "durable.js")) }],
  ]);
  const durableBytes = files.get("/durable.js"); assert.ok(durableBytes);
  assert.equal(createHash("sha256").update(durableBytes.bytes).digest("hex"), durable.identity.bundleSha256);
  const server = createServer((request, response) => {
    const file = files.get(request.url ?? "/");
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin"); response.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    if (file === undefined) { response.writeHead(404).end(); return; }
    // Observe the actual bundle response independently on all three pages.
    if (request.url === "/durable.js") response.setHeader("Cache-Control", "no-store");
    response.setHeader("Content-Type", file.type); response.end(file.bytes);
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    const address = server.address();
    if (address === null || typeof address === "string") { throw new Error("browser-fixture-address-invalid"); }
    const executablePath = process.env["EF_QUALIFICATION_BROWSER"] ?? process.env["C6A_CHROMIUM"];
    browser = await chromium.launch({ headless: true, ...(executablePath === undefined ? {} : { executablePath }), args: ["--no-sandbox"] });
    // The durable journey uses multiple real pages in the same storage partition.
    // browser.newPage() owns a single-page context and rejects a second page.
    const context = await browser.newContext();
    const page = await context.newPage();
    const workerCloses: Promise<void>[] = []; let nativeWorkerCloseCount = 0;
    page.on("worker", worker => { workerCloses.push(new Promise<void>(resolve => {
      worker.once("close", () => { nativeWorkerCloseCount += 1; resolve(); });
    })); });
    await page.goto("http://127.0.0.1:" + String(address.port) + "/");
    await page.waitForFunction(() => window.__c6aResult !== undefined || window.__c6aError !== undefined, undefined, { timeout: 60_000 });
    const outcome = await page.evaluate(() => ({ result: window.__c6aResult, error: window.__c6aError }));
    if (outcome.error !== undefined) { throw new Error("browser-corpus-failed:" + outcome.error); }
    if (workerCloses.length !== 2) { throw new Error("browser-worker-contexts-not-observed"); }
    await Promise.race([Promise.all(workerCloses), new Promise<never>((_, reject) => {
      const alarm = setTimeout(() => { reject(new Error("browser-worker-close-not-observed")); }, 5_000); alarm.unref();
    })]);
    await page.goto("http://127.0.0.1:" + String(address.port) + "/portable");
    await page.waitForFunction(() => window.__efPortableReady === true || window.__efPortableError !== undefined);
    assert.equal(await page.evaluate(() => window.__efPortableError), undefined);
    const expectStatus = async (wanted: string): Promise<void> => {
      await page.waitForFunction(value => document.getElementById("status")?.textContent === value || window.__efPortableError !== undefined, wanted);
      assert.equal(await page.evaluate(() => window.__efPortableError), undefined);
      assert.equal(await page.locator("#status").textContent(), wanted);
    };
    await page.locator("#prepare-valid").click(); await expectStatus("prepared");
    assert.equal(await page.locator("#heading").textContent(), "No contribution applied");
    await page.locator("#apply").click(); await expectStatus("applied");
    const expectedHeading = "Browser review 1.0.0: Review queue";
    assert.equal(await page.locator("#heading").textContent(), expectedHeading);
    assert.equal(await page.locator("#heading").getAttribute("data-digest"), "sha256:" + "a".repeat(64));
    const omissions = await page.evaluate(() => window.__efPortableObservation?.omissions);
    const expectedOmissions = [{ id: "optional/presentation", extensionPoint: { id: "browser/unknown", revision: 1 },
      contract: { id: "browser/heading-options", revision: 1 }, operation: "add", reason: "unknown-point" }] satisfies readonly OmittedPointContribution[];
    assert.deepEqual(omissions, expectedOmissions);
    const refusals = [
      ["required", "unknown-required-point"], ["optional-invalid", "invalid-contribution-payload"],
      ["optional-operation", "unsupported-point-operation"], ["expired", "catalog-not-current"], ["wrong-authority", "wrong-authority"],
    ] as const;
    for (const [mode, reason] of refusals) {
      await page.locator("#prepare-" + mode).click(); await expectStatus(reason);
      await page.locator("#apply").click(); await expectStatus("not-prepared");
      assert.equal(await page.locator("#heading").textContent(), expectedHeading);
      assert.equal(await page.evaluate(() => window.__efPortableObservation?.effects), 1, "Rejected preparation cannot leave an executable prior candidate");
    }
    await page.locator("#prepare-valid").click(); await expectStatus("prepared");
    await page.locator("#revoke").click(); await expectStatus("revoked");
    await page.locator("#apply").click(); await expectStatus("authority-refused");
    assert.equal(await page.evaluate(() => window.__efPortableObservation?.effects), 1);
    assert.equal(await page.locator("#heading").textContent(), expectedHeading);
    await page.locator("#dispose").click(); await expectStatus("disposed");
    const disposed = await page.evaluate(() => window.__efPortableObservation);
    assert.ok(disposed?.disposed);
    assert.equal(disposed.listenerCalls, 16);
    assert.deepEqual(disposed.readerAuthorities, Array<string>(7).fill("authority.team"), "Failed selected authority must never call the default reader");
    for (const id of portableButtonIds) await page.locator("#" + id).click();
    assert.deepEqual(await page.evaluate(() => window.__efPortableObservation), disposed, "Removed listeners must not even enter their callbacks");
    assert.equal(await page.locator("#heading").textContent(), expectedHeading);
    assert.equal(await page.locator("#status").textContent(), "disposed");
    const durableObserved = await observeDurableBrowser(context, "http://127.0.0.1:" + String(address.port) + "/durable", durable.identity.bundleSha256);
    return { status: "passed", version: browser.version(), nativeWorkerCloseCount, packageBytes: "same-installed-archive", result: outcome.result,
      durable: { ...durableObserved, cohort: durable.cohort, provenance: durable.provenance, identity: durable.identity,
        installedDeclarations: "strict types:[]", sourceFallback: false },
      portable: { status: "passed", archives: portable.archives, installedDeclarations: "strict types:[]", runtimeDependencies: [],
        inertImport: "passed", sourceFallback: false, heading: expectedHeading, effects: disposed.effects,
        optionalOmissions: omissions, refusals: refusals.map(([mode, reason]) => ({ mode, reason })),
        authorityRefusal: "current receiver", listenerDisposal: "actual callback removal", readerAuthorities: disposed.readerAuthorities } };
  } finally {
    try { await browser?.close(); }
    finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => { server.close(cause => { if (cause) { reject(cause); } else { resolve(); } }); });
    }
  }
}
