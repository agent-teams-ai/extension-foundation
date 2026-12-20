import { readTitleAuthoringHttpText } from "./title-authoring-http.js";
import type { IncomingMessage } from "node:http";
import assert from "node:assert/strict";
import type { TitleAuthoringPublication } from "../../../tests/fixtures/packaged-artifact/title-authoring-session.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createTitleHost, type TitleConsent } from "../title-host.js";
import { createTitleAuthoringSession } from "../title-authoring-session.js";
import { selectWasmTitleChain } from "../chain-wasm-consumer.js";
import { captureProjectBasis } from "../project-selection.js";
import { executeTitleRule, type TitleTestRuntime } from "../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js";
import type { ArtifactRequest, NodeArtifactTools } from "@extension-foundation/node-artifact";

/** Read-only Docker admission of the exact pinned image; never pulls or selects an alternative. */
export async function readTitleRuntimeAvailability(runtime: TitleTestRuntime) {
  try {
    const observed = await runtime.runFile(runtime.dockerPath, ["image", "inspect", "--format", "{{.Id}}", runtime.imageId],
      { cwd: runtime.scratchRoot, timeout: 15000, maxBuffer: 4096 });
    if (observed.stdout.trim() === runtime.imageId) return Object.freeze({ status: "available" as const, imageId: runtime.imageId });
  } catch { /* An unavailable exact image never authorizes a fallback. */ }
  return Object.freeze({ status: "refused" as const, reason: "execution-unavailable" as const, phase: "image-admission" as const });
}

/** Open inside the separately installed LMU0.4 TEST Host, never the author package. */
export async function openTitleAuthoringDriver(input: {
  readonly initial: readonly ArtifactRequest[];
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly authorRoot: string;
  readonly snapshotRevision: () => string;
  readonly runtime: TitleTestRuntime;
  readonly afterPrepare?: (generationId: string) => Promise<void>;
  readonly afterGuest?: (generationId: string, index: number) => Promise<void>;
  readonly publishSource: (captured: TitleAuthoringPublication) => Promise<readonly ArtifactRequest[]>;
}) {
  const basis = captureProjectBasis({ domainId: "TEST/title-authoring", installationId: "TEST/title-authoring-installation",
    scope: "example/publishing", target: "wasm32/extism-v1" },
    { desiredRevision: "TEST/authoring-desired-1", configurationRevision: "TEST/authoring-config-1" });
  const initial = await selectWasmTitleChain({ basis, generationId: "TEST/authoring-initial", tools: input.tools,
    stagingRoot: input.stagingRoot, artifacts: input.initial, currentBasis: () => basis.basisId });
  return createTitleAuthoringSession({ initial, tools: input.tools, stagingRoot: input.stagingRoot, authorRoot: input.authorRoot,
    snapshotRevision: input.snapshotRevision, publishSource: input.publishSource,
    ...(input.afterPrepare === undefined ? {} : { afterPrepare: input.afterPrepare }),
    ...(input.afterGuest === undefined ? {} : { afterGuest: input.afterGuest }),
    execute: async (artifact, title, signal) => {
      const admission = await readTitleRuntimeAvailability(input.runtime);
      if (admission.status !== "available") throw Object.assign(new Error("TEST isolated execution unavailable"), admission);
      const bytes = artifact.copyModule();
      const digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}` as const;
      if (artifact.facts.files.find(file => file.kind === "module" && file.path === artifact.facts.entry)?.digest !== digest) {
        throw new Error("title-module-capture-mismatch");
      }
      const result = await executeTitleRule(input.runtime, { bytes, digest }, title, signal);
      if (result.status !== "returned") throw new Error("title-native-refused:" + result.reason);
      return result.result;
    } });
}

/** Private child configuration, never included in the author kit or model context. */
export function titleAuthoringPublisherClient(endpoint: { readonly url: string; readonly nonce: string }) {
  const url = new URL(endpoint.url);
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.pathname !== "/prepare" ||
      !/^[a-f0-9]{64}$/u.test(endpoint.nonce)) throw new Error("invalid-test-publisher-endpoint");
  return async (captured: TitleAuthoringPublication): Promise<readonly ArtifactRequest[]> => {
    const response = await fetch(url, { method: "POST", headers: { authorization: "Bearer " + endpoint.nonce,
      "content-type": "application/json" }, body: JSON.stringify(captured), signal: AbortSignal.timeout(600_000) });
    if (!response.ok) throw new Error("test-publication-refused");
    if (response.body === null) throw new Error("test-publication-empty-response");
    const text = await readTitleAuthoringHttpText(response.body, 512 * 1024);
    const value: unknown = JSON.parse(text);
    if (value === null || typeof value !== "object" || !("artifacts" in value) || !Array.isArray(value.artifacts) ||
        value.artifacts.length !== 3) throw new Error("invalid-test-publication-response");
    return value.artifacts.map((artifact: Record<string, unknown>) => {
      const { signatureBytes, ...facts } = artifact;
      if (!Array.isArray(signatureBytes) || signatureBytes.length > 65536 ||
          signatureBytes.some(byte => !Number.isInteger(byte) || byte < 0 || byte > 255)) throw new Error("invalid-test-signature-capture");
      // Authentication/schema checks remain with selectWasmTitleChain and the artifact verifier.
      return { ...facts, signatureBundle: Uint8Array.from(signatureBytes) } as unknown as ArtifactRequest;
    });
  };
}

/** Finite author TEST role. Owner invoke/head ports never appear on this HTTP surface. */
export async function serveTitleAuthoringDriver(session: Awaited<ReturnType<typeof openTitleAuthoringDriver>>, input: {
  readonly scope: string;
  readonly nonce: string;
  readonly ownerNonce: string;
  readonly cancellationProbe?: { readonly inspect: () => { readonly held: boolean; readonly guestCalls: number }; readonly release: () => void };
}) {
  const { createServer } = await import("node:http");
  if (!/^[a-f0-9]{64}$/u.test(input.nonce) || !/^[a-f0-9]{64}$/u.test(input.ownerNonce) || input.nonce === input.ownerNonce) throw new Error("invalid-test-session-role");
  let closing = false;
  let pendingBodies = 0;
  const readRequestBody = async (request: IncomingMessage, limit: number) => {
    pendingBodies++;
    try {
      return await readTitleAuthoringHttpText(request, limit);
    } finally { pendingBodies--; }
  };
  const flights = new Set<Promise<unknown>>();
  const invocations = new Map<string, { readonly generationId: string; readonly controller: AbortController; started: boolean }>();
  const terminalInvocations = new Map<string, string>();
  let closure: Promise<Awaited<ReturnType<typeof session.close>>> | undefined;
  const drain = () => closure ??= (async () => {
    closing = true; for (const entry of invocations.values()) entry.controller.abort();
    input.cancellationProbe?.release();
    await Promise.allSettled([...flights]); invocations.clear(); return session.close();
  })();
  const server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(body)); };
    if (request.method === "POST" && request.url === "/close" && request.headers.authorization === "Bearer " + input.ownerNonce) {
      const cleanup = await drain(); reply(200, { status: "closed", cleanup }); server.close(); return;
    }
    if (!closing && request.headers.authorization === "Bearer " + input.ownerNonce) {
      if (request.method === "GET" && request.url === "/owner/head") {
        try { reply(200, session.readActualHead()); } catch { reply(409, { status: "refused", reason: "unsupported-owner-state" }); }
        return;
      }
      if (request.method === "GET" && request.url === "/owner/prepared") {
        try { reply(200, session.ownerPrepared()); } catch { reply(409, { status: "refused", reason: "unsupported-owner-state" }); }
        return;
      }
      if (request.method === "POST" && request.url === "/owner/approve") {
        try {
          const value: unknown = JSON.parse(await readRequestBody(request, 32768));
          if (value === null || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
              !("attemptId" in value) || typeof value.attemptId !== "string" || !("preview" in value)) throw new Error("invalid-request");
          if (closing) { reply(409, { status: "refused", reason: "session-closing" }); return; }
          reply(200, session.approvePrepared(value.attemptId, value.preview));
        } catch { reply(400, { status: "refused", reason: "invalid-owner-confirmation" }); }
        return;
      }
      if (request.method === "GET" && request.url === "/owner/cancel-probe" && input.cancellationProbe !== undefined) {
        reply(200, input.cancellationProbe.inspect()); return;
      }
      if (request.method === "POST" && request.url === "/owner/cancel-probe-release" && input.cancellationProbe !== undefined) {
        input.cancellationProbe.release(); reply(200, { status: "released" }); return;
      }
      if (request.method === "GET" && request.url === "/owner/invocations") {
        reply(200, { active: [...invocations.entries()].map(([invocationId, entry]) => ({ invocationId,
          generationId: entry.generationId, started: entry.started, aborted: entry.controller.signal.aborted })) }); return;
      }
      if (request.method === "POST" && request.url === "/owner/cancel") {
        try {
          const value: unknown = JSON.parse(await readRequestBody(request, 4096));
          if (value === null || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
              !("invocationId" in value) || typeof value.invocationId !== "string" || !/^[a-f0-9-]{36}$/u.test(value.invocationId) ||
              !("expectedGenerationId" in value) || typeof value.expectedGenerationId !== "string") throw new Error("invalid-request");
          if (closing) throw new Error("session-closing");
          const terminal = terminalInvocations.get(value.invocationId);
          if (terminal !== undefined) { reply(200, { status: terminal === value.expectedGenerationId ? "already-terminal" : "refused" }); return; }
          let entry = invocations.get(value.invocationId);
          if (entry === undefined) {
            if (invocations.size >= 4 || terminalInvocations.size >= 64 || session.readActualHead().head.generationId !== value.expectedGenerationId) throw new Error("invocation-budget");
            entry = { generationId: value.expectedGenerationId, controller: new AbortController(), started: false };
            invocations.set(value.invocationId, entry);
          }
          if (entry.generationId !== value.expectedGenerationId) throw new Error("wrong-generation");
          entry.controller.abort(); reply(200, { status: "cancellation-requested" });
        } catch { reply(409, { status: "refused", reason: "owner-cancellation-refused" }); }
        return;
      }
      if (request.method === "POST" && request.url === "/owner/invoke") {
        let admitted: { invocationId: string; generationId: string } | undefined;
        const flight = (async () => {
          const value: unknown = JSON.parse(await readRequestBody(request, 16384));
          if (value === null || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 3 ||
              !("invocationId" in value) || typeof value.invocationId !== "string" || !/^[a-f0-9-]{36}$/u.test(value.invocationId) ||
              !("expectedGenerationId" in value) || typeof value.expectedGenerationId !== "string" || value.expectedGenerationId.length > 128 ||
              !("title" in value) || typeof value.title !== "string" || value.title.length > 4096 || terminalInvocations.has(value.invocationId)) throw new Error("invalid-request");
          if (closing) throw new Error("session-closing");
          let entry = invocations.get(value.invocationId);
          if (entry === undefined) {
            if (invocations.size >= 4 || terminalInvocations.size >= 64) throw new Error("invocation-budget");
            entry = { generationId: value.expectedGenerationId, controller: new AbortController(), started: false };
            invocations.set(value.invocationId, entry);
          }
          if (entry.started || entry.generationId !== value.expectedGenerationId) throw new Error("invocation-reused");
          entry.started = true; admitted = { invocationId: value.invocationId, generationId: value.expectedGenerationId };
          reply(200, await session.invokeActive(value.expectedGenerationId, value.title, entry.controller.signal));
        })().catch(cause => reply(409, { status: "refused", reason: cause instanceof Error && cause.message === "stale-generation" ? "stale-generation" : "owner-invocation-refused" }));
        flights.add(flight);
        try { await flight; } finally {
          if (admitted !== undefined) { invocations.delete(admitted.invocationId); terminalInvocations.set(admitted.invocationId, admitted.generationId); }
          flights.delete(flight);
        }
        return;
      }
      reply(404, { status: "refused", reason: "unsupported-owner-command" }); return;
    }
    if (closing || request.headers.authorization !== "Bearer " + input.nonce) { reply(403, { status: "refused", reason: "scope-denied" }); return; }
    if (request.method === "GET" && request.url?.startsWith("/inspect")) {
      const url = new URL(request.url, "http://127.0.0.1");
      if (url.pathname !== "/inspect") { reply(404, { status: "refused", reason: "unsupported-command" }); return; }
      if (url.search === "") { reply(200, session.inspect()); return; }
      const action = url.searchParams.get("action"); const operationId = url.searchParams.get("operationId");
      const scope = url.searchParams.get("scope");
      if (!["prepare", "preview", "try", "update"].includes(action ?? "") || operationId === null ||
          !/^[A-Za-z0-9/_-]{1,96}$/u.test(operationId) || scope === null || [...url.searchParams].length !== 3) {
        reply(400, { status: "refused", reason: "invalid-inspection" }); return;
      }
      reply(200, session.inspectOperation(action!, operationId, scope)); return;
    }
    const action = request.url?.slice(1);
    if (request.method !== "POST" || !["prepare", "preview", "try", "update"].includes(action ?? "")) { reply(404, { status: "refused", reason: "unsupported-command" }); return; }
    const flight = (async () => {
      const value: unknown = JSON.parse(await readRequestBody(request, 16384));
      const fields = ["action", "scope", "snapshotRevision", "operationId", "sourcePath", "metadataPath"];
      if (value === null || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== fields.length ||
          !fields.every(key => key in value && typeof (value as Record<string, unknown>)[key] === "string" && ((value as Record<string, string>)[key]?.length ?? 0) <= 4096) ||
          (value as Record<string, unknown>).action !== action || (value as Record<string, unknown>).scope !== input.scope) {
        reply(400, { status: "refused", reason: "invalid-request" }); return;
      }
      if (closing) { reply(409, { status: "refused", reason: "session-closing" }); return; }
      const result = await session.coordinate(value as import("../../../tests/fixtures/packaged-artifact/title-authoring-session.js").TitleAuthoringRequest);
      reply(200, result);
    })().catch(() => reply(400, { status: "refused", reason: "invalid-request" }));
    flights.add(flight);
    try { await flight; } finally { flights.delete(flight); }
  });
  server.requestTimeout = 600_000;
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("test-session-not-bound");
  return Object.freeze({ url: `http://127.0.0.1:${address.port}`,
    inspect: () => Object.freeze({ closing, pendingBodies, controllers: invocations.size, requests: flights.size }),
    close: async () => {
    const cleanup = await drain();
    await new Promise<void>((resolve, reject) => server.close(error => error && (!("code" in error) || error.code !== "ERR_SERVER_NOT_RUNNING") ? reject(error) : resolve()));
    return cleanup;
  } });
}

/** Existing finite native runner plus durable TEST obligations; never an author command. */
export async function createTitleAuthoringRuntime(input: { readonly scratchRoot: string; readonly imageId: `sha256:${string}`; readonly cleanupJournalRoot: string; readonly dockerPath: string; readonly dockerUseSudo: boolean }): Promise<TitleTestRuntime> {
  const { createProcessExecutor } = await import("node-or-bun");
  const { createNodeProcessAdapter } = await import("node-or-bun/node");
  const { open, readFile, rename, mkdir, readdir } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { isDeepStrictEqual } = await import("node:util");
  for (const kind of ["pending", "settled"]) await mkdir(join(input.cleanupJournalRoot, kind), { recursive: true });
  if ((await readdir(join(input.cleanupJournalRoot, "pending"))).length !== 0) throw new Error("unresolved-title-native-obligations");
  const finite = createProcessExecutor(createNodeProcessAdapter());
  const journal = (kind: "pending" | "settled", operationId: string) => {
    if (!/^[a-f0-9-]{36}$/u.test(operationId)) throw new Error("invalid-title-cleanup-operation");
    return join(input.cleanupJournalRoot, kind, operationId + ".json");
  };
  const sync = async (kind: "pending" | "settled") => { const directory = await open(join(input.cleanupJournalRoot, kind), "r"); try { await directory.sync(); } finally { await directory.close(); } };
  return { scratchRoot: input.scratchRoot, imageId: input.imageId, dockerPath: input.dockerPath,
    runFile: async (command, args, options) => {
      if (command !== input.dockerPath) throw new Error("title-native-command-mismatch");
      const result = await finite.run({ command: input.dockerUseSudo ? "/usr/bin/sudo" : input.dockerPath, args: input.dockerUseSudo ? ["-n", input.dockerPath, ...args] : [...args], cwd: options.cwd,
        timeoutMs: options.timeout, maxCaptureBytesTotal: options.maxBuffer, strictUtf8: true });
      if (result.exitCode !== 0 || result.signal !== null) throw new Error("title-native-command-failed");
      return { stdout: result.stdout, stderr: result.stderr };
    },
    recordCleanupObligation: async obligation => {
      const file = await open(journal("pending", obligation.operationId), "wx", 0o600);
      try { await file.writeFile(JSON.stringify(obligation)); await file.sync(); } finally { await file.close(); }
      await sync("pending");
    },
    settleCleanupObligation: async obligation => {
      const pending = journal("pending", obligation.operationId);
      let recorded: unknown;
      try { recorded = JSON.parse(await readFile(pending, "utf8")); }
      catch (cause) {
        if (cause !== null && typeof cause === "object" && "code" in cause && cause.code === "ENOENT" &&
            isDeepStrictEqual(JSON.parse(await readFile(journal("settled", obligation.operationId), "utf8")), obligation)) return;
        throw cause;
      }
      if (!isDeepStrictEqual(recorded, obligation)) throw new Error("title-cleanup-obligation-mismatch");
      await rename(pending, journal("settled", obligation.operationId)); await sync("settled"); await sync("pending");
    } };
}

/** Actual LMU rejection at its publication CAS after a catalog change during B preparation. */
export async function observeTitleAuthoringSnapshotRace(input: Parameters<typeof openTitleAuthoringDriver>[0], request: {
  readonly sourcePath: string; readonly metadataPath: string; readonly scope: string; readonly snapshotRevision: string;
}) {
  let revision = request.snapshotRevision;
  let heldGeneration: string | undefined;
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const session = await openTitleAuthoringDriver({ ...input, snapshotRevision: () => revision,
    afterPrepare: async generationId => { if (generationId === heldGeneration) { entered.resolve(); await release.promise; } } });
  let updating: ReturnType<typeof session.coordinate> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finalCleanup: Awaited<ReturnType<typeof session.close>> | undefined;
  const observation = await (async () => {
  try {
    const initial = session.readActualHead();
    const before = await session.invokeActive(initial.head.generationId, "[BUG] Empty title", new AbortController().signal);
    assert.equal(before.status, "returned");
    for (const action of ["prepare", "preview", "try"] as const) {
      const observed = await session.coordinate({ ...request, action, operationId: "snapshot-race/" + action });
      assert.equal(observed.status, action === "prepare" ? "prepared" : action === "preview" ? "previewed" : "tried");
    }
    const prepared = session.ownerPrepared();
    assert.equal(prepared.status, "known");
    if (prepared.status !== "known") throw new Error("missing-snapshot-race-preview");
    const attemptId = "snapshot-race/update";
    assert.equal(session.approvePrepared(attemptId, prepared.preview).status, "approved");
    heldGeneration = prepared.preview.candidate.generationId;
    updating = session.coordinate({ ...request, action: "update", operationId: attemptId });
    const deadline = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("snapshot-race-barrier-timeout")), 60_000); });
    await Promise.race([entered.promise, deadline, updating.then(() => { throw new Error("snapshot-race-ended-before-barrier"); })]);
    if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
    revision = `sha256:${createHash("sha256").update(revision + "/changed-during-prepare").digest("hex")}`;
    release.resolve();
    const observed = await updating;
    assert.equal(observed.status, "refused");
    assert.equal(observed.reason, "stale-snapshot");
    assert.equal(observed.facts?.publication, "rejected");
    assert.deepEqual(session.readActualHead(), initial);
    assert.deepEqual(session.inspectOperation("update", attemptId, request.scope), { status: "known", receipt: observed });
    assert.deepEqual(await session.coordinate({ ...request, action: "update", operationId: attemptId }), observed,
      "Original rejected receipt survives changed freshness without another update");
    const after = await session.invokeActive(initial.head.generationId, "[BUG] Empty title", new AbortController().signal);
    assert.equal(after.status, "returned");
    if (before.status === "returned" && after.status === "returned") {
      assert.equal(before.generationId, initial.head.generationId); assert.equal(after.generationId, initial.head.generationId);
      assert.deepEqual(after.value, before.value);
    }
    return Object.freeze({ profile: "TEST/title-authoring-snapshot-cas", status: "passed", publication: observed.facts?.publication,
      reason: observed.reason, admittedGeneration: initial.head.generationId, rejectedGeneration: heldGeneration,
      originalReceipt: "retained", previousGeneration: "actual-native-invocation-still-returned" });
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    release.resolve();
    if (updating !== undefined) await updating;
    const cleanup = await session.close();
    finalCleanup = cleanup;
    assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []);
    assert.ok(cleanup.reports.every(report => report.owner === "author-directory" ? "status" in report && report.status === "closed" : "projection" in report && report.projection !== undefined));
  }
  })();
  assert.ok(finalCleanup !== undefined, "Original cleanup evidence must be retained");
  const closingRace = await observeTitleAuthoringCloseBodyRace(input);
  return Object.freeze({ ...observation, cleanup: finalCleanup, closingRace });
}

/** Real held-body regression: closing cannot admit invocation, cancellation, approval or author effects. */
export async function observeTitleAuthoringCloseBodyRace(input: Parameters<typeof openTitleAuthoringDriver>[0]) {
  const { request: requestHttp } = await import("node:http");
  const { setTimeout: delay } = await import("node:timers/promises");
  const cases = [];
  for (const action of ["invoke", "cancel", "coordinate", "approve"] as const) {
    let nativeCommands = 0;
    let invocationCalls = 0;
    let coordinateCalls = 0;
    let approvalCalls = 0;
    const session = await openTitleAuthoringDriver({ ...input, runtime: { ...input.runtime,
      runFile: (...args) => { nativeCommands++; return input.runtime.runFile(...args); } } });
    const observedSession = Object.freeze({ ...session, invokeActive: (...args: Parameters<typeof session.invokeActive>) => {
      invocationCalls++; return session.invokeActive(...args);
    }, coordinate: (...args: Parameters<typeof session.coordinate>) => { coordinateCalls++; return session.coordinate(...args); },
      approvePrepared: (...args: Parameters<typeof session.approvePrepared>) => { approvalCalls++; return session.approvePrepared(...args); } });
    const ownerNonce = randomBytes(32).toString("hex");
    const authorNonce = randomBytes(32).toString("hex");
    const server = await serveTitleAuthoringDriver(observedSession, { scope: "example/publishing", ownerNonce, nonce: authorNonce });
    const head = session.readActualHead();
    const body = JSON.stringify(action === "coordinate" ? { action: "prepare", sourcePath: "rule.wat", metadataPath: "declarations.json",
      scope: "example/publishing", snapshotRevision: input.snapshotRevision(), operationId: "held-body/prepare" } :
      action === "approve" ? { attemptId: "held-body/update", preview: {} } :
      { invocationId: randomUUID(), expectedGenerationId: head.head.generationId, ...(action === "invoke" ? { title: "[BUG] Empty title" } : {}) });
    const terminal = Promise.withResolvers<{ status: number | undefined; body: unknown }>();
    void terminal.promise.catch(() => undefined);
    const raw = requestHttp(new URL(action === "coordinate" ? "/prepare" : "/owner/" + action, server.url), { method: "POST", headers: {
      authorization: "Bearer " + (action === "coordinate" ? authorNonce : ownerNonce), "content-type": "application/json", "content-length": Buffer.byteLength(body) } }, response => {
      let text = "";
      response.on("data", (chunk: Buffer) => { text += chunk.toString("utf8"); });
      response.on("error", terminal.reject);
      response.on("end", () => { try { terminal.resolve({ status: response.statusCode, body: JSON.parse(text) }); } catch (cause) { terminal.reject(cause); } });
    });
    raw.on("error", terminal.reject);
    raw.setTimeout(60_000, () => raw.destroy(new Error("held-body-observation-timeout")));
    let bodyCompleted = false;
    let cleanup: Awaited<ReturnType<typeof server.close>> | undefined;
    try {
      raw.write(body.slice(0, -1));
      for (let turn = 0; server.inspect().pendingBodies !== 1; turn++) {
        if (turn >= 3000) throw new Error("held-body-read-not-entered");
        await delay(10);
      }
      assert.equal(server.inspect().controllers, 0);
      const closing = server.close();
      assert.equal(server.inspect().closing, true);
      raw.end(body.slice(-1)); bodyCompleted = true;
      const response = await terminal.promise;
      assert.equal(response.status, 409);
      assert.ok(response.body !== null && typeof response.body === "object" && "reason" in response.body &&
        response.body.reason === (action === "invoke" ? "owner-invocation-refused" : action === "cancel" ? "owner-cancellation-refused" : "session-closing"));
      cleanup = await closing;
      assert.equal(invocationCalls, 0); assert.equal(coordinateCalls, 0); assert.equal(approvalCalls, 0); assert.equal(nativeCommands, 0);
      assert.equal(server.inspect().controllers, 0); assert.equal(server.inspect().pendingBodies, 0);
      assert.deepEqual(session.readActualHead(), head);
      assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []);
    } finally {
      if (!bodyCompleted) raw.end(body.slice(-1));
      try { await terminal.promise; } finally { raw.destroy(); cleanup = await server.close(); }
    }
    assert.ok(cleanup !== undefined, "Original held-body close evidence must be retained");
    cases.push(Object.freeze({ action, status: "refused-after-close", invocationCalls, coordinateCalls, approvalCalls, nativeCommands, cleanup }));
  }
  return Object.freeze({ profile: "TEST/title-owner-held-body-close", cases: Object.freeze(cases) });
}

/** Actual confined reader and Docker admission controls; all files and identities are disposable TEST inputs. */
export async function observeTitleAuthoringBoundaryControls(input: Parameters<typeof openTitleAuthoringDriver>[0], paths: {
  readonly localSource: string; readonly localMetadata: string; readonly foreignSource: string; readonly foreignMetadata: string;
  readonly sourceLink: string; readonly metadataLink: string;
}) {
  let publications = 0; let runtimeCommands = 0; let rejectedPublications = 0;
  let roles: Awaited<ReturnType<typeof observeTitleAuthoringRoleControls>> | undefined;
  const nativeOperations: string[] = [];
  const session = await openTitleAuthoringDriver({ ...input,
    publishSource: captured => { publications++; return input.publishSource(captured); },
    runtime: { ...input.runtime, runFile: (...args) => { runtimeCommands++; return input.runtime.runFile(...args); },
      recordCleanupObligation: async obligation => { nativeOperations.push(obligation.operationId); await input.runtime.recordCleanupObligation(obligation); } } });
  const head = session.readActualHead(); const refusals = [];
  assert.equal(session.inspect().authorDirectory, "open");
  try {
    for (const [sourcePath, metadataPath, expected] of [
      [paths.foreignSource, paths.localMetadata, "source-outside-test-project"],
      [paths.sourceLink, paths.localMetadata, "source-outside-test-project"],
      [paths.localSource, paths.foreignMetadata, "metadata-outside-test-project"],
      [paths.localSource, paths.metadataLink, "metadata-outside-test-project"],
      ["nested/rule.wat", paths.localMetadata, "source-outside-test-project"],
      [paths.localSource, "nested/declarations.json", "metadata-outside-test-project"],
      ["hard-rule.wat", paths.localMetadata, "source-not-regular"],
    ] as const) {
      const result = await session.coordinate({ action: "prepare", sourcePath, metadataPath, scope: "example/publishing",
        snapshotRevision: input.snapshotRevision(), operationId: "confinement/" + refusals.length });
      assert.equal(result.status, "refused"); assert.equal(result.reason, expected);
      assert.equal(publications, 0); assert.equal(runtimeCommands, 0); assert.deepEqual(session.readActualHead(), head);
      refusals.push(result.reason);
    }
    const { writeFile, unlink } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const badSource = "invalid-utf8-rule.wat", badMetadata = "invalid-utf8-declarations.json";
    await writeFile(join(input.authorRoot, badSource), Uint8Array.of(0xff), { flag: "wx" });
    try {
      await writeFile(join(input.authorRoot, badMetadata), Uint8Array.of(0xff), { flag: "wx" });
      try {
        for (const [sourcePath, metadataPath, reason] of [[badSource, paths.localMetadata, "invalid-source-encoding"],
          [paths.localSource, badMetadata, "invalid-metadata-encoding"]] as const) {
          const request = { action: "prepare" as const, sourcePath, metadataPath, scope: "example/publishing",
            snapshotRevision: input.snapshotRevision(), operationId: "encoding/" + reason };
          const result = await session.coordinate(request);
          assert.equal(result.status, "refused"); assert.equal(result.reason, reason);
          assert.deepEqual(await session.coordinate(request), result, "Input refusal is deterministic and retained");
          assert.equal(publications, 0); assert.equal(runtimeCommands, 0);
          assert.equal(session.inspect().preparationInvalidated, false); assert.deepEqual(session.readActualHead(), head);
          refusals.push(reason);
        }
      } finally { await unlink(join(input.authorRoot, badMetadata)); }
    } finally { await unlink(join(input.authorRoot, badSource)); }
    rejectedPublications = publications;
    const accepted = await session.coordinate({ action: "prepare", sourcePath: paths.localSource, metadataPath: paths.localMetadata,
      scope: "example/publishing", snapshotRevision: input.snapshotRevision(), operationId: "confinement/normal" });
    assert.equal(accepted.status, "prepared"); assert.equal(publications, 1); assert.equal(runtimeCommands, 0);
    roles = await observeTitleAuthoringRoleControls(session, () => ({ publications, runtimeCommands, nativeOperations: Object.freeze([...nativeOperations]) }));
  } finally {
    const cleanup = await session.close(); assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []);
    assert.equal(session.inspect().authorDirectory, "closed"); assert.equal(session.inspect().activeCaptures, 0);
  }
  await assert.rejects(input.runtime.runFile("TEST/unconfigured-docker-command", [],
    { cwd: input.runtime.scratchRoot, timeout: 15000, maxBuffer: 4096 }), /title-native-command-mismatch/u,
    "A caller-selected command must be refused before the configured process executes");
  assert.equal((await readTitleRuntimeAvailability(input.runtime)).status, "available", "Control must establish actual Docker/pinned-image access");
  const absentImage = `sha256:${"0".repeat(64)}` as const;
  const images = await input.runtime.runFile(input.runtime.dockerPath, ["image", "ls", "--no-trunc", "--quiet"],
    { cwd: input.runtime.scratchRoot, timeout: 15000, maxBuffer: 1024 * 1024 });
  assert.ok(!images.stdout.split(/\s+/u).includes(absentImage));
  const observedCommands: string[][] = [];
  const unavailableRuntime = { ...input.runtime, imageId: absentImage,
    runFile: (...args: Parameters<TitleTestRuntime["runFile"]>) => { observedCommands.push([...args[1]]); return input.runtime.runFile(...args); } };
  const availability = await readTitleRuntimeAvailability(unavailableRuntime);
  assert.deepEqual(availability, { status: "refused", reason: "execution-unavailable", phase: "image-admission" });
  const unavailable = await openTitleAuthoringDriver({ ...input, runtime: unavailableRuntime });
  let cleanup;
  try {
    const current = unavailable.readActualHead();
    const result = await unavailable.invokeActive(current.head.generationId, "[BUG] Empty title", new AbortController().signal);
    assert.notEqual(result.status, "returned"); assert.deepEqual(unavailable.readActualHead(), current);
    assert.ok(observedCommands.length >= 2 && observedCommands.every(args => args[0] === "image" && args[1] === "inspect" && args.at(-1) === absentImage),
      "Unavailable admission must not reach container/guest commands or another image");
  } finally { cleanup = await unavailable.close(); assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []); }
  const preparationInvalidation = await observeTitleAuthoringPreparationInvalidation(input, paths);
  const publishedMetadataMismatch = await observeTitlePublishedMetadataMismatch(input, paths);
  const closePublishRace = await observeTitleAuthoringClosePublishRace(input, paths);
  return Object.freeze({ profile: "TEST/title-authoring-boundary-controls", preparationInvalidation, publishedMetadataMismatch, closePublishRace, confinement: { refusals, rejectedPublications, normalPublications: publications, rejectedRuntimeCommands: 0, directoryLifetime: "opened-before-endpoint-closed-after-captures" },
    roles, unavailable: { availability, admissionCommands: observedCommands.length, guestCommands: observedCommands.filter(args => args[0] !== "image" || args[1] !== "inspect").length, fallback: "none", cleanup } });
}

/** A typed publisher fault returns real signed bytes for different valid author metadata. */
export async function observeTitlePublishedMetadataMismatch(input: Parameters<typeof openTitleAuthoringDriver>[0], paths: {
  readonly localSource: string; readonly localMetadata: string;
}) {
  const { readFile, writeFile, unlink } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const metadata = await readFile(join(input.authorRoot, paths.localMetadata), "utf8");
  const alternative = JSON.parse(metadata) as { payload: { label: string } }[];
  assert.equal(alternative.length, 1); alternative[0]!.payload.label = "Different component";
  const alternateMetadata = JSON.stringify(alternative);
  assert.notEqual(alternateMetadata, metadata);
  const leaf = "published-metadata-mismatch.json";
  let leafCreated = false;
  let publications = 0;
  const session = await openTitleAuthoringDriver({ ...input, publishSource: async captured => {
    publications++;
    // The fixture publisher signs its original metadata. The author requested
    // another valid declaration, so selection must reject the actual mismatch.
    return input.publishSource({ ...captured, metadata,
      metadataDigest: `sha256:${createHash("sha256").update(metadata).digest("hex")}` });
  } });
  try {
    await writeFile(join(input.authorRoot, leaf), alternateMetadata, { flag: "wx", mode: 0o600 }); leafCreated = true;
    const head = session.readActualHead();
    const request = { action: "prepare" as const, sourcePath: paths.localSource, metadataPath: leaf,
      scope: "example/publishing", snapshotRevision: input.snapshotRevision(), operationId: "metadata-mismatch/original" };
    const original = await session.coordinate(request);
    assert.equal(original.status, "refused"); assert.equal(original.reason, "published-metadata-mismatch");
    assert.equal(publications, 1); assert.equal(session.inspect().preparationInvalidated, true);
    assert.deepEqual(await session.coordinate(request), original);
    assert.deepEqual(session.inspectOperation("prepare", request.operationId, request.scope), { status: "known", receipt: original });
    const next = await session.coordinate({ ...request, metadataPath: paths.localMetadata, operationId: "metadata-mismatch/next" });
    assert.equal(next.status, "refused"); assert.equal(next.reason, "preparation-invalidated");
    assert.equal(publications, 1); assert.deepEqual(session.readActualHead(), head);
    return Object.freeze({ profile: "TEST/title-published-metadata-mismatch", original: original.reason,
      next: next.reason, publications, originalReceipt: "retained", head: "unchanged" });
  } finally {
    try {
      const cleanup = await session.close();
      assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []);
    } finally { if (leafCreated) await unlink(join(input.authorRoot, leaf)); }
  }
}

/** Closing must drain an admitted publisher response before retiring the actual Host/directory. */
export async function observeTitleAuthoringClosePublishRace(input: Parameters<typeof openTitleAuthoringDriver>[0], paths: {
  readonly localSource: string; readonly localMetadata: string;
}) {
  const { setTimeout: delay } = await import("node:timers/promises");
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  let publications = 0;
  const session = await openTitleAuthoringDriver({ ...input, publishSource: async captured => {
    publications++;
    const artifacts = await input.publishSource(captured);
    entered.resolve(); await release.promise; return artifacts;
  } });
  const head = session.readActualHead();
  const request = { action: "prepare" as const, sourcePath: paths.localSource, metadataPath: paths.localMetadata,
    scope: "example/publishing", snapshotRevision: input.snapshotRevision(), operationId: "close-publish/original" };
  const order: string[] = [];
  const preparing = session.coordinate(request).then(result => { order.push("coordinate"); return result; });
  let closing: ReturnType<typeof session.close> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([entered.promise, preparing.then(() => { throw new Error("prepare-ended-before-publisher-barrier"); }),
      new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("publisher-barrier-timeout")), 60_000); })]);
    if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
    closing = session.close().then(result => { order.push("close"); return result; });
    assert.equal(session.inspect().closed, true);
    const next = await session.coordinate({ ...request, operationId: "close-publish/next" });
    assert.equal(next.status, "refused"); assert.equal(next.reason, "session-closed");
    assert.equal(publications, 1);
    assert.deepEqual(session.inspectOperation("prepare", request.operationId, request.scope), { status: "pending" });
    await Promise.race([closing.then(() => { throw new Error("close-completed-before-admitted-publisher-settled"); }), delay(100)]);
    assert.equal(session.inspect().authorDirectory, "open");
    assert.deepEqual(session.readActualHead(), head);
    release.resolve();
    const original = await preparing;
    assert.equal(original.status, "refused"); assert.equal(original.reason, "stale-snapshot");
    const cleanup = await closing;
    assert.deepEqual(order, ["coordinate", "close"]);
    assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []);
    assert.equal(session.inspect().authorDirectory, "closed");
    assert.deepEqual(await session.coordinate(request), original);
    assert.deepEqual(session.inspectOperation("prepare", request.operationId, request.scope), { status: "known", receipt: original });
    assert.equal(publications, 1); assert.deepEqual(session.readActualHead(), head);
    return Object.freeze({ profile: "TEST/title-close-publisher-drain", original: original.reason, next: next.reason,
      publications, order: Object.freeze([...order]), heldClose: "pending-until-publisher-settled", originalReceipt: "retained", cleanup });
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    release.resolve(); await preparing;
    if (closing !== undefined) await closing; else await session.close();
  }
}

/** A successful publisher response followed by stale freshness cannot silently retry publication. */
export async function observeTitleAuthoringPreparationInvalidation(input: Parameters<typeof openTitleAuthoringDriver>[0], paths: {
  readonly localSource: string; readonly localMetadata: string;
}) {
  let revision = input.snapshotRevision();
  let publications = 0;
  const nativeOperations: string[] = [];
  const session = await openTitleAuthoringDriver({ ...input, snapshotRevision: () => revision,
    runtime: { ...input.runtime, recordCleanupObligation: async obligation => {
      nativeOperations.push(obligation.operationId); await input.runtime.recordCleanupObligation(obligation);
    } },
    publishSource: async captured => {
      publications++;
      const artifacts = await input.publishSource(captured);
      revision = `sha256:${createHash("sha256").update(revision + "/after-publication").digest("hex")}`;
      return artifacts;
    } });
  try {
    const initial = session.readActualHead();
    const before = await session.invokeActive(initial.head.generationId, "[BUG] Empty title", new AbortController().signal);
    assert.equal(before.status, "returned");
    const request = { action: "prepare" as const, sourcePath: paths.localSource, metadataPath: paths.localMetadata,
      scope: "example/publishing", snapshotRevision: revision, operationId: "preparation-invalidation/original" };
    const original = await session.coordinate(request);
    assert.equal(original.status, "refused"); assert.equal(original.reason, "stale-snapshot");
    assert.equal(publications, 1); assert.equal(session.inspect().preparationInvalidated, true);
    assert.deepEqual(session.inspectOperation("prepare", request.operationId, request.scope), { status: "known", receipt: original });
    assert.deepEqual(await session.coordinate(request), original);
    const next = await session.coordinate({ ...request, snapshotRevision: revision, operationId: "preparation-invalidation/next" });
    assert.equal(next.status, "refused"); assert.equal(next.reason, "preparation-invalidated");
    assert.equal(publications, 1, "No second publisher invocation after a successful response became stale");
    assert.deepEqual(session.readActualHead(), initial);
    const after = await session.invokeActive(initial.head.generationId, "[BUG] Empty title", new AbortController().signal);
    assert.equal(after.status, "returned");
    if (before.status === "returned" && after.status === "returned") assert.deepEqual(after.value, before.value);
    return Object.freeze({ profile: "TEST/title-preparation-invalidation", original: original.reason, next: next.reason,
      publications, nativeOperations: Object.freeze([...nativeOperations]), previousGeneration: "actual-native-invocation-still-returned", originalReceipt: "retained" });
  } finally {
    const cleanup = await session.close();
    assert.equal(cleanup.complete, true); assert.equal(cleanup.settled, true); assert.deepEqual(cleanup.debts, []);
  }
}

/** Actual authority/request ports: graph dependencies and borrowed consent never grant a child a data route. */
export async function observeTitleAuthoringRoleControls(session: Awaited<ReturnType<typeof openTitleAuthoringDriver>>,
  counters: () => { readonly publications: number; readonly runtimeCommands: number; readonly nativeOperations: readonly string[] }) {
  const authority = session.readActualHead();
  assert.ok(authority.plan.bindings.some(row => row.consumer === "test.rule" && row.provider.id === "test.heading"));
  const nonce = randomBytes(32).toString("hex"), ownerNonce = randomBytes(32).toString("hex");
  const server = await serveTitleAuthoringDriver(session, { scope: "example/publishing", nonce, ownerNonce });
  let parentReads = 0, parentReceives = 0;
  let grant: TitleConsent | undefined;
  const context = Object.freeze({ user: "TEST-parent-owner", workspace: "TEST-parent-workspace", document: "TEST-parent-document", revision: "1" });
  const selection = Object.freeze({ ...context, installation: "TEST-parent-installation", planId: authority.candidate.closureId,
    artifacts: authority.artifacts, policyRevision: "TEST-parent-policy", configurationRevision: authority.configurationRevision,
    permission: "personal-title/button/self" as const, candidate: authority.candidate });
  const request = async (path: string, role: string, body?: unknown) => {
    const response = await fetch(new URL(path, server.url), { method: body === undefined ? "GET" : "POST",
      headers: { authorization: "Bearer " + role, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, value: await response.json() as unknown };
  };
  const parent = createTitleHost({ current: () => context, selection: () => selection, consent: () => grant,
    authorityRevision: () => "TEST-parent-authority-1", isActiveCandidate: candidate => candidate.generationId === session.readActualHead().head.generationId,
    canRead: () => true, readTitle: () => { parentReads++; return "[BUG] Empty title"; }, confirm: preview => { grant = preview; return true; },
    invoke: async (title, signal) => {
      const result = await session.invokeActive(authority.head.generationId, title, signal);
      assert.equal(result.status, "returned");
      if (result.status !== "returned") throw new Error("legitimate-parent-title-invocation-refused");
      return result.value;
    }, receive: () => { parentReceives++; return true; } });
  try {
    assert.equal(parent.confirm(parent.preview()), true);
    assert.equal((await parent.run(parent.button())).status, "remark");
    assert.equal(parentReads, 1); assert.equal(parentReceives, 1);
    assert.ok(counters().nativeOperations.length > 0);
    assert.equal(new Set(counters().nativeOperations).size, counters().nativeOperations.length);
    const baseline = { ...counters(), parentReads, parentReceives, head: session.readActualHead() };
    assert.deepEqual(await request("/owner/head", ownerNonce), { status: 200, value: session.readActualHead() });
    assert.deepEqual(await request("/owner/invoke", nonce, { invocationId: randomUUID(), expectedGenerationId: authority.head.generationId,
      title: "[BUG] Empty title" }), { status: 404, value: { status: "refused", reason: "unsupported-command" } });
    const borrowed = { invocationId: randomUUID(), expectedGenerationId: authority.head.generationId,
      title: "[BUG] Empty title", parentGrant: grant, provider: "test.heading", consumer: "test.rule" };
    for (const path of ["/owner/invoke", "/owner/forward"]) {
      assert.deepEqual(await request(path, nonce, borrowed), { status: 404, value: { status: "refused", reason: "unsupported-command" } });
    }
    const query = (operation: string, scope: string) => "/inspect?" + new URLSearchParams({ action: "prepare", operationId: operation, scope });
    const own = await request(query("confinement/normal", "example/publishing"), nonce);
    assert.equal(own.status, 200);
    assert.ok(own.value !== null && typeof own.value === "object" && "status" in own.value && own.value.status === "known");
    const foreign = await request(query("confinement/normal", "TEST-foreign-scope"), nonce);
    assert.deepEqual(foreign, { status: 200, value: { status: "refused", reason: "scope-denied" } });
    assert.deepEqual(await request(query("does-not-exist", "TEST-foreign-scope"), nonce), foreign);
    const observer = randomBytes(32).toString("hex");
    for (const operation of ["confinement/normal", "does-not-exist"]) {
      assert.deepEqual(await request(query(operation, "example/publishing"), observer), { status: 403, value: { status: "refused", reason: "scope-denied" } });
    }
    for (const path of ["/owner/original-error", "/owner/receipt"]) {
      assert.deepEqual(await request(path, nonce), { status: 404, value: { status: "refused", reason: "unsupported-command" } });
    }
    assert.deepEqual({ ...counters(), parentReads, parentReceives, head: session.readActualHead() }, baseline);
    return Object.freeze({ profile: "TEST/title-authoring-role-boundaries", parentRead: "actual-typed-native-title-result", parentReads, parentReceives,
      parentNativeOperations: baseline.nativeOperations, borrowedParentGrant: "protected-owner-invoke-route-denied-to-author",
      childForward: "unsupported-capability", ownDiagnostic: "known-read-only", foreignDiagnostic: "uniform-scope-denial-before-lookup",
      originalAccess: "unsupported-raw-error-and-receipt-routes", nestedEffects: 0 });
  } finally { parent.close(); await server.close(); }
}
