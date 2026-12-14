import { contributionsForBinding, matchPointContributions, type OwnerExtensionPoint, type PointContribution } from "@extension-foundation/core";
import { prepareDocumentComposition, plainFormatProvider, markedFormatProvider, type FormatProvider } from "@fixture/portable-document-gm";
import type { DocumentSnapshot, ExportDeliveryPort, ExportResult } from "@fixture/portable-document";
import { createScope } from "@get-modular/resources";
import type { CandidateDescription, CompatibilityPort, PreparationPort, UpdateRuntime, UpdateHandle, InvocationOutcome, Head, PublicationState, UpdateSnapshot } from "live-module-updates";
import { openBrowserAuthorityStore, BrowserAuthorityRefused, type BrowserAuthorityStore, type BrowserHostSession, type BrowserOriginalLookup, type DurableStatus } from "live-module-updates/browser";

// This is a trusted, preloaded test profile, not a browser artifact verifier.
export function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
export function sameCandidate(left: CandidateDescription, right: CandidateDescription) {
  return left.generationId === right.generationId && left.closureId === right.closureId && left.profile === right.profile &&
    left.contract.id === right.contract.id && left.contract.revision === right.contract.revision;
}
type Style = "plain" | "marked";
interface Payload { readonly style: Style }
const point = { id: "browser/document-format", revision: 1,
  contracts: [{ id: "browser/format-options", revision: 1, operation: "add", validate(value: unknown): value is Payload {
    return typeof value === "object" && value !== null && Object.keys(value).length === 1 && "style" in value &&
      (value.style === "plain" || value.style === "marked");
  } }] } as const satisfies OwnerExtensionPoint<Payload>;
const providers = Object.freeze({ plain: plainFormatProvider, marked: markedFormatProvider });
function contribution(style: string, revision = 1): PointContribution {
  return { schemaVersion: 2, id: "browser/format", extensionPoint: { id: point.id, revision: point.revision },
    contract: { id: "browser/format-options", revision }, operation: "add", required: true, payload: { style } };
}
interface Selection { readonly candidate: CandidateDescription; readonly provider: FormatProvider }
export async function selectProfile() {
  const selections = new Map<string, Selection>();
  for (const [generationId, style] of [["A", "plain"], ["B", "marked"]] as const) {
    const result = matchPointContributions([contribution(style)], [point]);
    check(result.ok && result.selected.length === 1, "ef-selection-refused");
    const projected = contributionsForBinding(result.selected, point, point.contracts[0]);
    check(projected.length === 1 && projected[0] === result.selected[0] && Object.isFrozen(projected), "ef-original-binding-projection");
    const selected = projected[0]!;
    const provider = providers[selected.payload.style];
    // Bind the actual accepted detached contribution and literal selected provider,
    // not a digest of a fictional browser executable or an authority credential.
    const bytes = new TextEncoder().encode(JSON.stringify({ profile: "ef-browser-format/v1", selected, implementationId: provider.implementationId }));
    const closureId = "sha256:" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
    selections.set(generationId, { provider, candidate: Object.freeze({ generationId, closureId,
      contract: Object.freeze({ id: "browser/document-format", revision: "1" }), profile: "cooperative-operation-v1" }) });
  }
  const incompatible = matchPointContributions([contribution("plain", 2)], [point]);
  const invalid = matchPointContributions([contribution("other")], [point]);
  check(!incompatible.ok && incompatible.reason === "unsupported-required-revision"
    && incompatible.contribution.id === "browser/format" && incompatible.contribution.contract.revision === 2, "wrong-revision-oracle");
  check(!invalid.ok && invalid.reason === "invalid-contribution-payload"
    && invalid.contribution.id === "browser/format" && !("payload" in invalid.contribution), "invalid-payload-oracle");
  const a = selections.get("A")!, b = selections.get("B")!;
  check(a.candidate.closureId !== b.candidate.closureId, "same-closure");
  const lookup = (candidate: CandidateDescription) => {
    const selected = selections.get(candidate.generationId);
    return selected !== undefined && sameCandidate(selected.candidate, candidate) ? selected : undefined;
  };
  const compatibility: CompatibilityPort = { check: ({ candidate }) => lookup(candidate) === undefined
    ? { status: "refused", reason: "candidate-mismatch" } : { status: "compatible" } };
  return { a, b, lookup, compatibility, refusals: [incompatible.reason, invalid.reason] };
}
interface Marker { readonly connected: () => boolean; readonly write: (content: string) => void; readonly remove: () => void }
interface Environment {
  readonly read: () => DocumentSnapshot;
  readonly mount: (generationId: string) => Marker;
  readonly isCurrent: (candidate: CandidateDescription) => boolean;
}
interface Gate { readonly entered: PromiseWithResolvers<void>; readonly hold: PromiseWithResolvers<void> }
export type BrowserArgs = readonly [boolean];
export function createFixture(profile: Awaited<ReturnType<typeof selectProfile>>, environment: Environment) {
  const observed = { prepared: 0, acquired: 0, released: 0, receiverCalls: 0, accepted: 0 };
  const markers = new Map<string, Marker>();
  let gate: Gate | undefined;
  const preparation: PreparationPort<BrowserArgs, ExportResult> = { open: ({ request: { candidate } }) => {
    let scope: ReturnType<typeof createScope> | undefined;
    let activeGate: Gate | undefined;
    return { async prepare() {
      const selected = profile.lookup(candidate);
      check(selected !== undefined, "unselected-candidate");
      observed.prepared++;
      scope = createScope({ name: "ef-browser-" + candidate.generationId });
      const composed = await prepareDocumentComposition(selected.provider);
      check(composed.status === "prepared", "gm-preparation-refused");
      const run = await composed.prepared.run({ scope: scope.resources, signal: scope.resources.signal, inputs: {
        state: { "fixture/document/state": { read: environment.read, commit: () => ({ status: "rejected", reason: "denied" }) } },
        delivery: { "fixture/export/delivery": { name: "browser-owned-output", setup: (): ExportDeliveryPort => {
          check(!markers.has(candidate.generationId), "duplicate-owner");
          const marker = environment.mount(candidate.generationId);
          markers.set(candidate.generationId, marker); observed.acquired++;
          return { prepare: async () => {
            if (activeGate !== undefined) { const captured = activeGate; activeGate = undefined; captured.entered.resolve(); await captured.hold.promise; }
            return { status: "ready" };
          }, commit: (revision, content) => {
            observed.receiverCalls++;
            check(marker.connected(), "released-during-admitted-work");
            if (!environment.isCurrent(candidate)) return { status: "rejected", reason: "denied" };
            if (environment.read().revision !== revision) return { status: "rejected", reason: "conflict" };
            marker.write(content); observed.accepted++;
            return { status: "published", revision, content };
          } };
        }, cleanup: () => {
          const marker = markers.get(candidate.generationId);
          check(marker !== undefined && marker.connected(), "duplicate-resource-release");
          marker.remove(); markers.delete(candidate.generationId); observed.released++;
        } } }
      } });
      check(run.status === "succeeded", "gm-run-refused");
      return { invoke: (_context, shouldHold) => {
        if (shouldHold) { check(gate !== undefined && activeGate === undefined, "invalid-gate"); activeGate = gate; }
        return run.roots.export.publish();
      } };
    }, close: () => scope?.control.close() ?? Promise.resolve({ complete: true, settled: true, debts: [] }) };
  } };
  return { preparation, observed, markers: () => [...markers.keys()].sort(),
    arm: () => { check(gate === undefined, "gate-in-use"); gate = { entered: Promise.withResolvers<void>(), hold: Promise.withResolvers<void>() }; return gate; },
    release: () => { gate?.hold.resolve(); gate = undefined; } };
}
const limits = { maxAttempts: 8, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 };
const domainId = "browser/ef-document";
const attemptId = "switch-B";
interface ObservedBrowser {
  readonly prepared: number; readonly acquired: number; readonly released: number;
  readonly receiverCalls: number; readonly accepted: number;
  readonly markers: readonly string[]; readonly actualMarkers: readonly (string | undefined)[];
  readonly head: Head | undefined; readonly borrowed: DocumentSnapshot;
}
export interface DurableBrowserApi {
  readonly refusals: readonly string[];
  readonly open: (mode: "create" | "openExisting") => Promise<{ readonly status: "attached" | "disabled"; readonly head: Head; readonly persistence: "persistent" | "best-effort" }>;
  readonly inspect: () => ObservedBrowser;
  readonly invoke: () => Promise<InvocationOutcome<ExportResult>>;
  readonly refuseWrongCandidate: () => Promise<UpdateSnapshot>;
  readonly hold: () => Promise<void>;
  readonly update: () => Promise<PublicationState>;
  readonly release: () => Promise<{ readonly outcome: InvocationOutcome<ExportResult>; readonly completion: UpdateSnapshot }>;
  readonly competingPage: () => Promise<{ readonly status: DurableStatus | undefined; readonly code: "domain-busy" }>;
  readonly original: () => Promise<BrowserOriginalLookup>;
  readonly disable: () => Promise<"applied" | "unknown">;
  readonly close: () => Promise<ObservedBrowser>;
}
export async function attachDurableBrowser(databaseName: string): Promise<DurableBrowserApi> {
  const profile = await selectProfile();
  const options = { domainId, incarnation: "ef-browser/v1", initial: profile.a.candidate, history: { maxAttempts: 8, maxBytes: 65_536 } };
  let store: BrowserAuthorityStore | undefined, session: BrowserHostSession | undefined;
  let runtime: UpdateRuntime<BrowserArgs, ExportResult> | undefined, held: Promise<InvocationOutcome<ExportResult>> | undefined;
  let update: UpdateHandle | undefined;
  const borrowed = document.createElement("p"); borrowed.id = "borrowed-document"; borrowed.textContent = "seed"; document.body.append(borrowed);
  const stateKey = databaseName + "/document";
  const read = (): DocumentSnapshot => {
    const value: unknown = JSON.parse(localStorage.getItem(stateKey) ?? "null");
    check(typeof value === "object" && value !== null && "revision" in value && value.revision === 0 && "text" in value && value.text === "seed", "borrowed-state-changed");
    check(borrowed.isConnected && borrowed.textContent === value.text, "borrowed-dom-changed");
    return { revision: value.revision, text: value.text };
  };
  const fixture = createFixture(profile, { read, isCurrent: candidate => {
    const state = session?.inspect(); return state !== undefined && state.enabled && state.serving && sameCandidate(candidate, state.candidate);
  }, mount: generationId => {
    const marker = document.createElement("output"); marker.dataset.generation = generationId; document.body.append(marker);
    return { connected: () => marker.isConnected, write: content => { marker.textContent = content; }, remove: () => marker.remove() };
  } });
  const api: DurableBrowserApi = {
    refusals: profile.refusals,
    async open(mode: "create" | "openExisting") {
      check(store === undefined && session === undefined, "owner-already-open");
      if (mode === "create") { check(localStorage.getItem(stateKey) === null, "unexpected-existing-borrowed-state"); localStorage.setItem(stateKey, JSON.stringify({ revision: 0, text: "seed" })); }
      read();
      store = await openBrowserAuthorityStore({ databaseName, persistence: "best-effort" });
      session = await store[mode](options);
      const result = await session.attach({ preparation: fixture.preparation, compatibility: profile.compatibility, limits });
      if (result.status === "attached") runtime = result.runtime;
      return { status: result.status, head: session.inspect().head, persistence: store.persistence };
    },
    inspect() { return { ...fixture.observed, markers: fixture.markers(), actualMarkers: Array.from(document.querySelectorAll("output[data-generation]"), m => (m as HTMLElement).dataset.generation).sort(), head: session?.inspect().head, borrowed: read() }; },
    invoke() { check(runtime !== undefined, "runtime-not-attached"); return runtime.invoke(false); },
    async refuseWrongCandidate() {
      check(runtime !== undefined && session !== undefined, "runtime-not-attached");
      const before = session.inspect().head;
      const prepared = fixture.observed.prepared;
      const rejected = runtime.startUpdate({ attemptId: "wrong-closure", candidate: { ...profile.b.candidate, generationId: "unselected-C", closureId: profile.a.candidate.closureId } });
      check(rejected.status === "started", "wrong-candidate-not-observed");
      const outcome = await rejected.handle.completion;
      check(outcome.planning.status === "refused" && outcome.planning.reason === "candidate-mismatch" && outcome.preparation.status === "not-started", "wrong-candidate-not-refused");
      check(fixture.observed.prepared === prepared && session.inspect().head.generationId === before.generationId && session.inspect().head.revision === before.revision, "refusal-mutated-active-head");
      return outcome;
    },
    async hold() { check(runtime !== undefined && held === undefined, "cannot-hold"); const gate = fixture.arm(); held = runtime.invoke(true); await Promise.race([gate.entered.promise, held.then(() => { throw new Error("old-work-did-not-hold"); })]); },
    async update() { check(runtime !== undefined && held !== undefined, "missing-old-work"); const result = runtime.startUpdate({ attemptId, candidate: profile.b.candidate }); check(result.status === "started", "update-not-started"); update = result.handle; return update.firstPublication; },
    async release() { check(held !== undefined && update !== undefined, "no-held-update"); fixture.release(); const outcome = await held; const completion = await update.completion; held = undefined; update = undefined; return { outcome, completion }; },
    async competingPage() {
      const probe = await openBrowserAuthorityStore({ databaseName, persistence: "best-effort" });
      try { const status = await probe.readStatus(domainId); try { const competing = await probe.openExisting(options); await competing.close(); throw new Error("competing-owner-admitted"); }
        catch (error) { check(error instanceof BrowserAuthorityRefused && error.code === "domain-busy", "wrong-competing-refusal"); return { status, code: error.code }; }
      } finally { await probe.close(); }
    },
    original() { check(session !== undefined, "missing-session"); return session.original(attemptId); },
    async disable() { check(session !== undefined, "missing-session"); return session.setEnabled(false); },
    async close() {
      fixture.release(); if (held !== undefined) await Promise.allSettled([held]);
      if (update !== undefined) await Promise.allSettled([update.completion]);
      held = undefined; update = undefined;
      if (session !== undefined) { const closed = await session.close(); check(closed.complete && closed.runtimeReleased && closed.bootstrapReleased, "browser-close-incomplete"); session = undefined; runtime = undefined; }
      await store?.close(); store = undefined; return api.inspect();
    }
  };
  return api;
}
