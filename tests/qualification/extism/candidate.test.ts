import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { Worker } from "node:worker_threads";
import { CAPABILITIES, createPlugin, type CallContext, type Plugin } from "@extism/extism";
import { arithmeticEffect, boundedLinearMemory, finiteWork, httpRequest, storeVariable, unavailableImport } from "./fixtures.ts";

/** Experimental candidate only. No production Host, WASI sandbox or total process-memory claim. */
const expectedVersion = "2.0.0-rc13";
const manifest: unknown = JSON.parse(await readFile(new URL("../../package.json", import.meta.resolve("@extism/extism")), "utf8"));
assert.ok(manifest !== null && typeof manifest === "object" && "version" in manifest);
assert.equal(manifest.version, expectedVersion, "Run this candidate against the exact independently installed archive");
const options = {
  useWasi: false, runInWorker: true, allowedHosts: [] as string[], allowedPaths: {},
  enableWasiOutput: false, timeoutMs: 250, memory: { maxPages: 4, maxVarBytes: 16, maxHttpResponseBytes: 1_024 },
};
const facts = { usefulEffects: 0, deniedReceivers: 0, deniedImports: 0, allowedRequests: 0, deniedRequests: 0,
  variableLimitRefusals: 0, originalWorkerExits: 0, currentWorkerExits: 0, usefulRestarts: 0 };

function bounded(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  assert.ok(bytes.length > 0 && bytes.length <= 1_024, "Only the fixed small qualification modules are admitted here");
  return bytes.slice().buffer;
}

/** TEST-only native oracle: observe the SDK-owned Worker, never create or supervise another Worker. */
function observeWorker(plugin: Plugin) {
  const worker: unknown = Reflect.get(plugin, "worker");
  assert.ok(worker instanceof Worker, "Exact candidate must expose its real SDK-owned Node Worker to the native oracle");
  let exited = false;
  const exit = once(worker, "exit").then(() => { exited = true; });
  return { worker, exit, exited: () => exited };
}

test("exact installed SDK selects actual Worker execution with WASI disabled", () => {
  assert.equal(CAPABILITIES.hasWorkerCapability, true);
  assert.equal(options.useWasi, false);
  for (const bytes of [arithmeticEffect, boundedLinearMemory, finiteWork, httpRequest, storeVariable]) {
    assert.equal(WebAssembly.validate(bounded(bytes)), true);
  }
});

test("useful Wasm arithmetic reaches the actual receiver; current revocation denies the next effect", { timeout: 10_000 }, async () => {
  let authorized = true;
  const received: number[] = [];
  const plugin = await createPlugin(bounded(arithmeticEffect), { ...options, functions: {
    qualification: { receive: (_context: unknown, value: number) => {
      if (!authorized) { facts.deniedReceivers++; throw new Error("qualification.receiver-denied"); }
      received.push(value);
    } },
  } });
  const native = observeWorker(plugin);
  try {
    await plugin.call("run");
    assert.deepEqual(received, [10]);
    facts.usefulEffects++;
    authorized = false;
    await assert.rejects(plugin.call("run"), /qualification\.receiver-denied/u);
    assert.deepEqual(received, [10]);
  } finally {
    await plugin.close();
    await native.exit;
  }
});

test("no-WASI admission refuses filesystem, process and privileged IPC imports before invocation", { timeout: 10_000 }, async () => {
  const { timeoutMs: _timeout, ...foregroundOptions } = options;
  for (const [namespace, field] of [
    ["wasi_snapshot_preview1", "path_open"], ["qualification", "spawn_process"], ["qualification", "privileged_ipc"],
  ] as const) {
    // Foreground link refusal creates no Worker that could outlive failed initialization.
    await assert.rejects(createPlugin(bounded(unavailableImport(namespace, field)), {
      ...foregroundOptions, runInWorker: false,
    }), /WASI is not enabled|import|module|function/u);
    facts.deniedImports++;
  }
});

test("Extism HTTP allowlist permits a loopback request and refuses a second before its receiver", { timeout: 10_000 }, async () => {
  let requests = 0;
  const server = createServer((_request, response) => { requests++; response.end("qualified"); });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address !== "string");
  const input = JSON.stringify({ url: "http://127.0.0.1:" + address.port + "/qualified", method: "GET" });
  assert.ok(Buffer.byteLength(input) <= 1_024);
  try {
    const allowed = await createPlugin(bounded(httpRequest), { ...options, allowedHosts: ["127.0.0.1"] });
    try { await allowed.call("run", input); assert.equal(requests, 1); facts.allowedRequests++; }
    finally { await allowed.close(); }
    const denied = await createPlugin(bounded(httpRequest), options);
    try { await assert.rejects(denied.call("run", input), /not allowed/u); assert.equal(requests, 1); facts.deniedRequests++; }
    finally { await denied.close(); }
  } finally { server.close(); await once(server, "close"); }
});

test("Extism variable storage enforces its selected small byte limit", { timeout: 10_000 }, async () => {
  const observed: (string | null)[] = [];
  const plugin = await createPlugin(bounded(storeVariable), { ...options, functions: {
    qualification: { report: (context: CallContext, address: bigint) => {
      observed.push(address === 0n ? null : context.read(address)?.string() ?? null);
    } },
  } });
  try {
    await plugin.call("run", "ok");
    await plugin.call("read", "ok");
    assert.deepEqual(observed, ["ok"], "The positive variable write must be observable");
    // This SDK reports var_set failure through its error channel, without rejecting this void export.
    // Observe the actual state: the denied large value is absent and the prior value survives.
    const deniedKey = "x".repeat(32);
    await plugin.call("run", deniedKey);
    await plugin.call("read", deniedKey);
    await plugin.call("read", "ok");
    assert.deepEqual(observed, ["ok", null, "ok"]);
    facts.variableLimitRefusals++;
  } finally { await plugin.close(); }
});

test("trusted Wasm memory witness observes its declared two-page maximum", { timeout: 10_000 }, async () => {
  const growth: number[] = [];
  const plugin = await createPlugin(bounded(boundedLinearMemory), { ...options, functions: {
    qualification: { receive: (_context: unknown, value: number) => { growth.push(value); } },
  } });
  try { await plugin.call("run"); assert.deepEqual(growth, [1, -1]); }
  finally { await plugin.close(); }
});

test("SDK timeout stops the original native Worker, restarts useful work, and close awaits current exit", { timeout: 10_000 }, async () => {
  const entries: number[] = [];
  const plugin = await createPlugin(bounded(finiteWork), { ...options, functions: {
    qualification: { receive: (_context: unknown, value: number) => { entries.push(value); } },
  } });
  const original = observeWorker(plugin);
  try {
    await assert.rejects(plugin.call("run"), /call canceled due to timeout/u);
    assert.deepEqual(entries, [1], "The original Wasm call entered before timeout");
    assert.equal(original.exited(), true, "Timeout result must follow actual original native exit");
    await original.exit;
    facts.originalWorkerExits++;
    const current = observeWorker(plugin);
    assert.notEqual(current.worker, original.worker);
    await plugin.call("ping");
    assert.deepEqual(entries, [1, 2]);
    facts.usefulRestarts++;
    await plugin.close();
    assert.equal(current.exited(), true, "close completion must follow actual current native exit");
    await current.exit;
    facts.currentWorkerExits++;
  } finally { await plugin.close(); }
});

after(() => {
  assert.deepEqual(facts, { usefulEffects: 1, deniedReceivers: 1, deniedImports: 3, allowedRequests: 1, deniedRequests: 1,
    variableLimitRefusals: 1, originalWorkerExits: 1, currentWorkerExits: 1, usefulRestarts: 1 });
  console.log(JSON.stringify({ profile: "experimental-extism-no-wasi-node", version: expectedVersion, node: process.version,
    options, facts, fixtureSha256: Object.fromEntries(Object.entries({ arithmeticEffect, boundedLinearMemory, finiteWork, httpRequest, storeVariable })
      .map(([name, bytes]) => [name, createHash("sha256").update(bytes).digest("hex")])),
    limits: "Variable/transfer budgets and this trusted module's declared memory maximum; no general guest/process memory ceiling" }));
});
