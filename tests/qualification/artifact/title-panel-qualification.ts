import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { createTitleHost, readTitlePlanProjection, type TitleConsent, type TitleSelection, type TitleGeneration, type TitlePlanProjection, type TitleAdditionalControl } from "../../fixtures/packaged-artifact/title-host-policy.ts";
import type { TitlePanelSnapshot } from "../../fixtures/packaged-artifact/title-host-policy.ts";
import { observeTitlePanelBrowser, withTitlePanelBrowser } from "./title-panel-driver.ts";

export interface TitlePanelAuthorityFacts {
  readonly head: { readonly generationId: string; readonly revision: string };
  readonly candidate: TitleGeneration;
  readonly artifacts: readonly string[];
  readonly configurationRevision: string;
  readonly plan: TitlePlanProjection;
}
export interface TitlePanelBackend {
  readonly readAuthority: () => Promise<unknown>;
  readonly invoke: (expectedGenerationId: string, title: string, signal: AbortSignal) => Promise<unknown>;
  readonly readPreparedUpdate: () => Promise<unknown>;
  readonly approvePrepared: () => Promise<void>;
  readonly updateRule: () => Promise<void>;
}

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const identity = (value: unknown): string => {
  if (typeof value !== "string" || value.length < 1 || value.length > 256) throw new Error("invalid-panel-authority-identity");
  return value;
};
/** Owner-only transport facts are revalidated and detached before the synthetic document adapter uses them. */
function readTitlePanelSelection(value: unknown): Omit<TitlePanelAuthorityFacts, "head"> {
  if (!record(value) || !record(value.candidate) || !record(value.candidate.contract) ||
    !Array.isArray(value.artifacts) || value.artifacts.length < 1 || value.artifacts.length > 16) throw new Error("invalid-panel-authority");
  const artifacts: string[] = [];
  for (const digest of value.artifacts) {
    if (typeof digest !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(digest)) throw new Error("invalid-panel-artifact");
    artifacts.push(digest);
  }
  const candidate = Object.freeze({ generationId: identity(value.candidate.generationId), closureId: identity(value.candidate.closureId),
    contract: Object.freeze({ id: identity(value.candidate.contract.id), revision: identity(value.candidate.contract.revision) }),
    profile: identity(value.candidate.profile) });
  const plan = readTitlePlanProjection(value.plan);
  if (JSON.stringify([...artifacts].sort()) !== JSON.stringify(plan.dependencies.map(row => row.digest).sort())) throw new Error("panel-plan-artifact-mismatch");
  return Object.freeze({ candidate, artifacts: Object.freeze(artifacts), configurationRevision: identity(value.configurationRevision), plan });
}

export function readTitlePanelAuthority(value: unknown): TitlePanelAuthorityFacts {
  if (!record(value) || !record(value.head)) throw new Error("invalid-panel-authority");
  const selected = readTitlePanelSelection(value);
  const head = Object.freeze({ generationId: identity(value.head.generationId), revision: identity(value.head.revision) });
  if (head.generationId !== selected.candidate.generationId) throw new Error("panel-head-candidate-mismatch");
  return Object.freeze({ ...selected, head });
}

/** Synthetic document/actors/consent, actual existing LMU+GM+verified Wasm+RUN child invocations. */
export async function qualifyTitlePanel(repository: string, directory: string, backend: TitlePanelBackend,
  expected: { readonly initial: string; readonly replacement: string }) {
  assert.notEqual(expected.initial, expected.replacement, "Browser acceptance requires an observable changed rule output");
  await mkdir(directory, { recursive: true });
  const renderer = join(repository, "fixtures/composed-review-consumer/title-panel.ts");
  const copiedRenderer = join(directory, "title-panel.ts");
  await writeFile(copiedRenderer, await readFile(renderer), { flag: "wx" });
  const copiedPolicy = join(directory, "title-host.ts");
  await writeFile(copiedPolicy, await readFile(join(repository, "tests/fixtures/packaged-artifact/title-host-policy.ts")), { flag: "wx" });
  const bootstrap = `import {attachTitlePanel} from "./title-panel.ts";
const command=async(action,value)=>{const response=await fetch("./"+action,{method:action==="snapshot"?"GET":"POST",headers:{"content-type":"application/json"},body:action==="snapshot"?undefined:JSON.stringify(value)});if(!response.ok)throw new Error("panel-unavailable");return response.json();};
const panel=attachTitlePanel(document.querySelector("main"),{readSnapshot:()=>command("snapshot"),invoke:click=>command("invoke",click),confirm:preview=>command("confirm",preview)});
window.__efTitlePanel=panel;await panel.refresh();`;
  const bundle = await build({ absWorkingDir: directory, stdin: { contents: bootstrap, resolveDir: directory,
    sourcefile: "title-panel-bootstrap.ts", loader: "ts" }, bundle: true, write: false, format: "esm", platform: "browser",
    target: "es2024", metafile: true });
  const bytes = bundle.outputFiles[0]?.contents; assert.ok(bytes !== undefined);
  const inputs = Object.keys(bundle.metafile.inputs).map(path => resolve(directory, path));
  assert.ok(inputs.includes(copiedRenderer));
  assert.ok(inputs.every(path => path === copiedRenderer || path === copiedPolicy || path === join(directory, "title-panel-bootstrap.ts") ||
    path === join(directory, "<stdin>")), "No Host authority or publisher code in the browser bundle");
  assert.equal(Buffer.from(bytes).includes("invalid-title-budget"), false, "Host state policy must be tree-shaken out of the browser bundle");
  const bundleSha256 = createHash("sha256").update(bytes).digest("hex");
  await writeFile(join(directory, "title-panel.js"), bytes, { flag: "wx" });
  const readAuthority = async () => readTitlePanelAuthority(await backend.readAuthority());
  let authority = await readAuthority();
  let authorityEpoch = 0;
  const refreshAuthority = async () => {
    const epoch = authorityEpoch;
    const observed = await readAuthority();
    // An update invalidates reads started before or during its publication.
    if (epoch === authorityEpoch) authority = observed;
  };
  let grant: TitleConsent | undefined;
  let grantEpoch = 0, commandRevision = 1, snapshotRevision = 0, commands = 0, titleReads = 0, confirmations = 0, displays = 0;
  let visible = true;
  let pendingUpdate: Extract<TitlePanelSnapshot, { visible: true }>["pendingUpdate"];
  let approvingUpdate: Promise<boolean> | undefined;
  let snapshotMode: "normal" | "external-markup" | "command-text" = "normal";
  const document = Object.freeze({ user: "TEST-panel-owner", workspace: "TEST-panel-workspace", document: "TEST-panel-document", revision: "1" });
  const selection = (): TitleSelection => ({ planId: authority.candidate.closureId, user: document.user, workspace: document.workspace,
    installation: "TEST-panel-installation", artifacts: authority.artifacts, policyRevision: "TEST-personal-policy-1",
    configurationRevision: authority.configurationRevision, permission: "personal-title/button/self", candidate: authority.candidate });
  let delayed: { entered: () => void; proceed: Promise<void>; settled: () => void; release: () => void } | undefined;
  let heldRelease: (() => void) | undefined;
  let heldAdmission: { entered: () => void; proceed: Promise<void> } | undefined;
  let releaseAdmission: (() => void) | undefined;
  const pending = new Set<Promise<unknown>>();
  const createTabHost = () => {
  const scoped = createTitleHost({ current: () => document, selection, consent: () => grant,
    authorityRevision: () => String(grantEpoch), isActiveCandidate: candidate => candidate.generationId === authority.head.generationId,
    canRead: context => host === scoped && context.user === document.user && context.workspace === document.workspace && context.document === document.document && context.revision === document.revision,
    readTitle: () => { titleReads++; return "[BUG] Empty title"; },
    confirm: preview => { if (host !== scoped) return false; grant = preview; grantEpoch++; confirmations++; snapshotRevision++; return true; },
    invoke: async (title, signal) => {
      if (signal.aborted) throw new Error("panel-cancelled");
      const generation = authority.head.generationId;
      const result = await backend.invoke(generation, title, signal);
      await refreshAuthority();
      if (host !== scoped) throw new Error("retired-panel-scope");
      if (result === null || typeof result !== "object" || !("status" in result) || result.status !== "returned" ||
        !("generationId" in result) || result.generationId !== generation || !("value" in result) || !Array.isArray(result.value) ||
        result.value.some(value => typeof value !== "string")) throw new Error("actual-title-invocation-not-returned");
      const held = delayed;
      if (held !== undefined) { delayed = undefined; held.entered(); await held.proceed; held.settled(); }
      return result.value;
    },
    receive: (_context, candidate) => {
      if (host !== scoped || candidate.generationId !== authority.head.generationId || grant === undefined) return false;
      displays++; return true;
    },
  });
  return scoped;
  };
  let host = createTabHost();
  const snapshot = async (route: string): Promise<TitlePanelSnapshot> => {
    const scopedHost = host; const scopedBase = activeOwnerBase;
    if (route !== scopedBase) return { visible: false, revision: "TEST-other-scope-1" };
    await refreshAuthority();
    if (host !== scopedHost || activeOwnerBase !== scopedBase) return { visible: false, revision: "TEST-retired-tab" };
    const revision = "TEST-panel-" + createHash("sha256").update(JSON.stringify([snapshotRevision, authority.head.revision, commandRevision])).digest("hex");
    if (!visible) return { visible: false, revision };
    const preview = scopedHost.preview();
    return { visible: true, revision, commandRevision, author: snapshotMode === "external-markup" ? '<img src="https://blocked.invalid/title">' : "TEST independent rule author",
      label: snapshotMode === "command-text" ? "invoke confirm delete" : "Personal title check",
      click: scopedHost.button(), preview, plan: authority.plan, ...(pendingUpdate === undefined ? {} : { pendingUpdate }), needsConfirmation: grant === undefined || JSON.stringify(grant) !== JSON.stringify(preview) };
  };
  // Distinct random TEST session routes are issued by the fixture, never accepted from click/body facts.
  const ownerBase = "/" + randomBytes(24).toString("hex") + "/";
  const otherBase = "/" + randomBytes(24).toString("hex") + "/";
  const secondTabBase = "/" + randomBytes(24).toString("hex") + "/";
  let activeOwnerBase = ownerBase;
  const server = createServer((request, response) => {
    const task = (async () => {
      const path = request.url ?? "";
      const reply = (status: number, value: unknown) => { response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }); response.end(JSON.stringify(value)); };
      if (path === "/title-panel.js" && request.method === "GET") { response.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" }); response.end(bytes); return; }
      if ((path === ownerBase || path === otherBase || path === secondTabBase) && request.method === "GET") {
        response.writeHead(200, { "content-type": "text/html", "cache-control": "no-store", "referrer-policy": "no-referrer" });
        response.end('<!doctype html><meta charset="utf-8"><title>TEST personal Review</title><main></main><script type="module" src="/title-panel.js"></script>'); return;
      }
      const scopedBase = activeOwnerBase; const scopedHost = host;
      const currentScope = () => activeOwnerBase === scopedBase && host === scopedHost;
      const owner = path.startsWith(scopedBase);
      if (request.method === "GET" && (path === ownerBase + "snapshot" || path === secondTabBase + "snapshot" || path === otherBase + "snapshot")) { reply(200, await snapshot(path.slice(0, -"snapshot".length))); return; }
      if (!owner || request.method !== "POST" || (path !== activeOwnerBase + "invoke" && path !== activeOwnerBase + "confirm")) { reply(403, { status: "refused", code: "scope-denied" }); return; }
      let body = "";
      for await (const chunk of request) { body += String(chunk); if (Buffer.byteLength(body) > 8192) { reply(413, { status: "refused", code: "budget" }); return; } }
      const value: unknown = JSON.parse(body);
      if (!currentScope()) { reply(403, { status: "refused", code: "scope-denied" }); return; }
      const admission = heldAdmission;
      if (admission !== undefined && path === scopedBase + "invoke") { heldAdmission = undefined; admission.entered(); await admission.proceed; }
      if (!currentScope()) { reply(403, { status: "refused", code: "scope-denied" }); return; }
      await refreshAuthority();
      if (!currentScope()) { reply(403, { status: "refused", code: "scope-denied" }); return; }
      if (path === scopedBase + "confirm") {
        if (pendingUpdate !== undefined && JSON.stringify(value) === JSON.stringify(pendingUpdate.preview)) {
          const reviewed = pendingUpdate;
          approvingUpdate ??= (async () => {
            if (!currentScope()) return false;
            await backend.approvePrepared();
            if (!currentScope()) return false;
            authorityEpoch++;
            try { await backend.updateRule(); } finally { authorityEpoch++; }
            if (!currentScope()) return false;
            await refreshAuthority();
            if (!currentScope()) return false;
            if (authority.candidate.closureId !== reviewed.preview.planId || JSON.stringify(scopedHost.preview()) !== JSON.stringify(reviewed.preview)) throw new Error("approved-update-authority-mismatch");
            const accepted = scopedHost.confirm(scopedHost.preview());
            pendingUpdate = undefined; snapshotRevision++;
            return accepted;
          })();
          reply(200, await approvingUpdate); return;
        }
        if (JSON.stringify(value) !== JSON.stringify(scopedHost.preview())) { reply(200, false); return; }
        reply(200, scopedHost.confirm(scopedHost.preview())); return;
      }
      commands++;
      if (commandRevision !== 1 || value === null || typeof value !== "object" || JSON.stringify(value) !== JSON.stringify(scopedHost.button())) {
        reply(200, { status: "refused", code: "stale-context" }); return;
      }
      reply(200, await scopedHost.run(scopedHost.button()));
    })().catch(() => { if (!response.headersSent) response.writeHead(503, { "content-type": "application/json" }); response.end('{"status":"error","code":"execution-failed"}'); });
    pending.add(task); void task.finally(() => pending.delete(task));
  });
  server.requestTimeout = 600_000;
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const address = server.address(); assert.ok(address !== null && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}`;
  try {
    const result = await withTitlePanelBrowser(async context => observeTitlePanelBrowser(context, { ownerUrl: url + ownerBase, secondTabUrl: url + secondTabBase, otherUserUrl: url + otherBase,
      bundlePath: "/title-panel.js", bundleSha256, expectedInitial: expected.initial, expectedReplacement: expected.replacement,
      controls: {
        refresh: async page => { await page.waitForFunction("window.__efTitlePanel !== undefined", undefined, { timeout: 15_000 }); await page.evaluate("window.__efTitlePanel.refresh()"); },
        close: async page => { await page.evaluate("window.__efTitlePanel.close()"); },
        inspect: async () => ({ commands, titleReads, confirmations, displays }),
        stageUpdate: async () => {
          const raw = await backend.readPreparedUpdate();
          const staged = readTitlePanelSelection(raw);
          if (!record(raw) || !Array.isArray(raw.examples) || raw.examples.length !== 3) throw new Error("invalid-pending-trial-examples");
          const examples: { readonly input: string; readonly outcome: "fits" | "remark" }[] = [];
          for (const row of raw.examples) {
            if (!record(row) || typeof row.input !== "string" || !["[BUG] (UI) Empty title", "[BUG] Empty title", "Empty title"].includes(row.input) ||
              (row.outcome !== "fits" && row.outcome !== "remark")) throw new Error("invalid-pending-trial-example");
            examples.push(Object.freeze({ input: row.input, outcome: row.outcome }));
          }
          let additionalControl: TitleAdditionalControl | undefined;
          if (raw.additionalControl !== undefined) {
            const control = raw.additionalControl;
            if (!record(control) || Object.keys(control).length !== 4 || control.input !== "[BUG] (A) Empty title" ||
              control.before !== "fits" || control.expectedAfter !== "remark" || typeof control.description !== "string" ||
              !/^[A-Za-z0-9 .,()'-]{1,200}$/u.test(control.description)) throw new Error("invalid-additional-control");
            additionalControl = Object.freeze({ input: control.input, before: control.before, expectedAfter: control.expectedAfter, description: control.description });
          }
          assert.notEqual(staged.candidate.generationId, authority.candidate.generationId);
          pendingUpdate = Object.freeze({ preview: Object.freeze({ ...host.preview(), planId: staged.candidate.closureId,
            artifacts: staged.artifacts, configurationRevision: staged.configurationRevision }), plan: staged.plan, examples: Object.freeze(examples), ...(additionalControl === undefined ? {} : { additionalControl }) });
          snapshotRevision++;
        },
        holdNextAdmission: async () => {
          const entered = Promise.withResolvers<void>(); const proceed = Promise.withResolvers<void>();
          releaseAdmission = () => proceed.resolve(); heldAdmission = { entered: () => entered.resolve(), proceed: proceed.promise };
          return { entered: entered.promise, release: releaseAdmission };
        },
        switchOwnerTab: async () => {
          host.close(); grant = undefined; grantEpoch++; snapshotRevision++;
          activeOwnerBase = secondTabBase; approvingUpdate = undefined; host = createTabHost();
        },
        setCommandRevision: async revision => { commandRevision = revision; snapshotRevision++; },
        setVisible: async value => { visible = value; snapshotRevision++; },
        setSnapshotMode: async mode => { snapshotMode = mode; snapshotRevision++; },
        holdNext: async () => { const entered = Promise.withResolvers<void>(); const proceed = Promise.withResolvers<void>(); const settled = Promise.withResolvers<void>();
          heldRelease = () => proceed.resolve(); delayed = { entered: () => entered.resolve(), proceed: proceed.promise, settled: () => settled.resolve(), release: heldRelease };
          return { entered: entered.promise, settled: settled.promise, release: heldRelease }; },
      } }));
    return { ...result, bundleSha256, rendererSourceSha256: createHash("sha256").update(await readFile(copiedRenderer)).digest("hex"),
      projectionDecoderSourceSha256: createHash("sha256").update(await readFile(copiedPolicy)).digest("hex"),
      actors: "synthetic-TEST-session-routes", document: "synthetic-one-field", backend: "existing-owner-driver-real-LMU-GM-Wasm-RUN" };
  } finally {
    host.close(); heldRelease?.(); releaseAdmission?.();
    await Promise.allSettled([...pending]);
    await new Promise<void>((resolve, reject) => server.close(error => error === undefined ? resolve() : reject(error)));
  }
}
