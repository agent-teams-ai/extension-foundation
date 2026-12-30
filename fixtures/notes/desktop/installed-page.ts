import { createStyleOwner, type FixturePage, type KitMount, type PageReservation, type PageSetup } from "@extension-foundation/host/dom";
import type { ViewItem } from "@extension-foundation/host/client";

export interface ModulePolicy {
  readonly fixture: { readonly plugin: string; readonly contribution: string; readonly digest: string; readonly view: number };
  readonly clientBytes: number; readonly clientTransfers: number; readonly pageBytes: number; readonly pageCharge: number;
}
export interface ModuleBridge {
  readonly policy: () => Promise<unknown>;
  readonly open: (input: { readonly from: ViewItem["from"]; readonly view: number }) => { readonly url: Promise<string>; readonly close: () => void };
}
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const positive = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** Only the trusted main process configures this TEST page; data are not a Host claim. */
export function modulePolicy(value: unknown): ModulePolicy | undefined {
  if (value === null) return undefined;
  if (!object(value) || !object(value.fixture) || typeof value.fixture.plugin !== "string" || typeof value.fixture.contribution !== "string" ||
      typeof value.fixture.digest !== "string" || !/^sha256:[0-9a-f]{64}$/u.test(value.fixture.digest) ||
      typeof value.fixture.view !== "number" || !Number.isSafeInteger(value.fixture.view) || value.fixture.view < 0 ||
      !positive(value.clientBytes) || !positive(value.clientTransfers) || !positive(value.pageBytes) || !positive(value.pageCharge) ||
      value.pageCharge > value.pageBytes) throw new Error("notes-module-policy-invalid");
  return { fixture: { plugin: value.fixture.plugin, contribution: value.fixture.contribution, digest: value.fixture.digest, view: value.fixture.view },
    clientBytes: value.clientBytes, clientTransfers: value.clientTransfers, pageBytes: value.pageBytes, pageCharge: value.pageCharge };
}

export function installedPage(policy: ModulePolicy, bridge: ModuleBridge, report: () => void): Omit<PageSetup, "theme" | "createField"> {
  let held = 0;
  const reserve = (_part: "web" | "style", maximum: number): PageReservation | undefined => {
    if (!Number.isSafeInteger(maximum) || maximum < 0 || policy.pageCharge < maximum || policy.pageCharge > policy.pageBytes - held) return undefined;
    held += policy.pageCharge;
    let active = true, retained = false;
    return {
      release: () => { if (!active) return; if (retained) throw new Error("notes-realm-custody-retained"); active = false; held -= policy.pageCharge; },
      retainUntilRealmRetired: () => { if (!active) throw new Error("notes-page-grant-closed"); retained = true; },
    };
  };
  const allows = (item: ViewItem, view: number): boolean => item.plugin === policy.fixture.plugin &&
    item.contribution === policy.fixture.contribution && item.digest === policy.fixture.digest && view === policy.fixture.view;
  const fixture: FixturePage = {
    allows, reserve,
    loadFile: async (item, view, part, signal): Promise<KitMount> => {
      if (part !== "web" || signal.aborted || !allows(item, view)) throw new Error("notes-view-unavailable");
      const handle = bridge.open({ from: item.from, view });
      const abort = (): void => { handle.close(); };
      signal.addEventListener("abort", abort, { once: true });
      try {
        if (signal.aborted) throw new Error("notes-view-unavailable");
        const url = await handle.url;
        if (signal.aborted || !allows(item, view)) throw new Error("notes-view-unavailable");
        const module: unknown = await import(url);
        if (signal.aborted || !allows(item, view) || !object(module) || typeof module.mount !== "function") throw new Error("notes-view-unavailable");
        return module.mount as KitMount;
      } finally { signal.removeEventListener("abort", abort); handle.close(); }
    },
  };
  return { styles: createStyleOwner(), fixture, reportError: report };
}
