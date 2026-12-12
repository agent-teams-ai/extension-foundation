import type * as Core from "@extension-foundation/core";
import type * as Catalog from "@extension-foundation/catalog";

interface Heading { readonly text: string }
interface Observation {
  effects: number;
  listenerCalls: number;
  readerAuthorities: string[];
  omissions: readonly unknown[];
  disposed: boolean;
}
declare global {
  interface Window {
    __efPortableReady?: boolean;
    __efPortableError?: string;
    __efPortableObservation?: Observation;
  }
}

/** Inert fixture facts; this portable profile does not implement browser TUF. */
export async function attachPortableHost(core: typeof Core, catalog: typeof Catalog): Promise<void> {
  const observation: Observation = { effects: 0, listenerCalls: 0, readerAuthorities: [], omissions: [], disposed: false };
  window.__efPortableObservation = observation;
  const source = { authorityId: "authority.team", metadataUrl: "https://catalog.example/metadata",
    targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64) };
  const fallback = { ...source, authorityId: "authority.other", metadataUrl: "https://other.example/metadata" };
  const router = catalog.createCatalogRouter({ sources: [source, fallback], namespaces: [],
    exact: [{ extensionId: "extension.heading", authorityId: source.authorityId }], defaultAuthorityId: fallback.authorityId });
  const query = { extensionId: "extension.heading", namespacePath: ["namespace.tools"], releaseVersion: "1.0.0" };
  const content = '{"authorityId":"authority.team","createdAt":"2026-12-01T00:00:00.000Z","expiresAt":"2026-12-31T00:00:00.000Z","releases":[{"digest":"sha256:' + "a".repeat(64) + '","extensionId":"extension.heading","namespacePath":["namespace.tools"],"publisherId":"publisher/fixture","releaseVersion":"1.0.0","repository":"registry.example/plugins/heading","status":"active"}],"schemaVersion":2,"version":1,"window":{"complete":true,"id":"window.browser","plugins":[{"extensionId":"extension.heading","namespacePath":["namespace.tools"]}],"target":"browser/chromium"}}';
  const element = (id: string): HTMLElement => {
    const value = document.getElementById(id);
    if (value === null) throw new Error("portable-host-element-missing:" + id);
    return value;
  };
  const status = element("status"); const output = element("heading");
  const point: Core.OwnerExtensionPoint<Heading> = { id: "browser/heading", revision: 1, contracts: [{ operation: "add",
    id: "browser/heading-options", revision: 1, validate(value): value is Heading {
      return typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
        "text" in value && typeof value.text === "string" && value.text.length > 0;
    } }] };
  const heading = { schemaVersion: 2, id: "document/heading", extensionPoint: { id: point.id, revision: 1 },
    contract: { id: "browser/heading-options", revision: 1 }, operation: "add", required: true, payload: { text: "Review queue" } };
  let pending: { readonly text: string; readonly digest: string } | undefined;
  let granted = true;
  const disposers: (() => void)[] = [];
  const listen = (id: string, action: () => void | Promise<void>): void => {
    const button = element(id);
    const listener = () => {
      observation.listenerCalls += 1;
      void Promise.resolve().then(action).catch(cause => {
        window.__efPortableError = cause instanceof Error ? cause.stack ?? cause.message : String(cause);
      });
    };
    button.addEventListener("click", listener);
    disposers.push(() => button.removeEventListener("click", listener));
  };
  const prepare = async (mode: string): Promise<void> => {
    pending = undefined;
    try {
      const chosen = await catalog.resolveCatalogCandidates(router, { ...query, target: "browser/chromium" }, async selected => {
        observation.readerAuthorities.push(selected.authorityId);
        const body = mode === "wrong-authority" ? content.replace('"authority.team"', '"authority.other"') : content;
        const bytes = new TextEncoder().encode(body);
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), value => value.toString(16).padStart(2, "0")).join("");
        return catalog.parseCatalogSnapshot(bytes, mode === "wrong-authority" ? fallback.authorityId : selected.authorityId,
          "sha256:" + hash, undefined, new Date(mode === "expired" ? "2026-12-31T00:00:00.000Z" : "2026-12-11T00:00:00.000Z"));
      });
      const release = catalog.selectCatalogRelease(chosen.facts, query);
      const optional = { ...heading, id: "optional/presentation", required: false,
        extensionPoint: { id: "browser/unknown", revision: 1 } };
      const candidate = mode === "required" ? [{ ...heading, extensionPoint: optional.extensionPoint }] :
        mode === "optional-invalid" ? [{ ...heading, required: false, payload: { text: "" } }] :
          mode === "optional-operation" ? [{ ...heading, required: false, operation: "replace" }] : [heading, optional];
      const matched = core.matchPointContributions(candidate, [point]);
      if (!matched.ok) { status.textContent = matched.reason; return; }
      observation.omissions = matched.omitted;
      pending = Object.freeze({ text: "Browser review " + release.releaseVersion + ": " + matched.selected[0]!.payload.text,
        digest: release.digest });
      status.textContent = "prepared";
    } catch (cause) {
      if (!(cause instanceof catalog.CatalogRefusal)) throw cause;
      status.textContent = cause.reason;
    }
  };
  for (const mode of ["valid", "required", "optional-invalid", "optional-operation", "expired", "wrong-authority"]) {
    listen("prepare-" + mode, () => prepare(mode));
  }
  listen("apply", () => {
    if (pending === undefined) { status.textContent = "not-prepared"; return; }
    if (!granted) { status.textContent = "authority-refused"; return; }
    output.textContent = pending.text; output.dataset["digest"] = pending.digest;
    observation.effects += 1; status.textContent = "applied";
  });
  listen("revoke", () => { granted = false; status.textContent = "revoked"; });
  listen("dispose", () => {
    for (const dispose of disposers) dispose();
    pending = undefined; observation.disposed = true; status.textContent = "disposed";
  });
  window.__efPortableReady = true;
}
