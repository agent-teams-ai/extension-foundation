import { openHost, PluginFileUnavailable } from "@extension-foundation/host";
import type { Area, Capabilities, CleanupReport, PluginFiles, Rights } from "@extension-foundation/host";
import type { Json } from "@extension-foundation/core";
import { noteSaved } from "@notes/app-contract";
import { applicationCapabilities, applicationRights } from "./app.ts";
import { local, type Application } from "./commands.ts";
import { pluginHistory } from "./db/history.ts";
import { secretStore } from "./db/secrets.ts";
import { faulty } from "./faults.ts";
import { notesIn } from "./db/notes.ts";
import { killing } from "./db/kill.ts";
import { closeDatabase, openDatabase } from "./db/orm.ts";
import { pluginFiles } from "./db/plugin-files.ts";
import { pluginStorage } from "./db/plugin-storage.ts";
import { connectionLines } from "./connections.ts";
import { connectionOutput } from "./connection-output.ts";
import { claimPolicy } from "./claim-policy.ts";
import { applicationCloser } from "./close-application.ts";
import type { PageData } from "./page-data.ts";
import { connectionAccount } from "./profile.ts";

const isObject = (value: Json): value is { readonly [name: string]: Json } => value !== null && typeof value === "object" && !Array.isArray(value);

/** TEST-only in-process borrow; it never owns or extends the application's lifetime. */
export interface TestApplicationBorrow {
  readonly area: Area;
  readonly files: Pick<PluginFiles, "read">;
}

/** The existing application close handle remains with a failed startup until cleanup settles. */
export class StartupCleanupPending extends Error {
  readonly close: () => Promise<CleanupReport>;
  readonly cleanupFailure: unknown;
  constructor(cause: unknown, close: () => Promise<CleanupReport>, cleanupFailure?: unknown) {
    super("notes-startup-cleanup-pending", { cause });
    this.close = close;
    this.cleanupFailure = cleanupFailure;
  }
}

/** No Host close handle exists when construction disposal itself failed. */
export class StartupCleanupUnresolved extends Error {
  readonly #owner: object;
  constructor(cause: unknown, owner: object) {
    super("notes-host-startup-cleanup-unresolved", { cause });
    this.#owner = owner;
  }
  /** Keep the acquired database owner reachable until the calling process stops. */
  keepGuard(): void { void this.#owner; }
}

/** A debt is not permission to release the database even if work has settled. */
export const requireComplete = (report: CleanupReport): CleanupReport => report.complete ? report : { ...report, settled: false };

async function releaseAfterFailure(orm: Awaited<ReturnType<typeof openDatabase>>, error: unknown): Promise<never> {
  try { await closeDatabase(orm); }
  catch (cleanupFailure) {
    throw new StartupCleanupUnresolved(new AggregateError([error, cleanupFailure], "notes-database-cleanup-failed", { cause: error }), orm);
  }
  throw error;
}

/** The database, the Host over it and the area of this application; `close` closes all, once. */
export async function openApplication(directory: string, options: {
  readonly connections?: boolean;
  readonly borrow?: (value: TestApplicationBorrow) => void;
  /** TEST-only: a synthetic account policy for a second subject; the app keeps its own rights. */
  readonly rights?: (base: Rights) => Rights;
  /** Synthetic C3 owner remains borrowed and must outlive the Host's settled close. */
  readonly testProject?: {
    readonly capabilities: (base: Capabilities) => Capabilities;
    readonly opening: NonNullable<Parameters<typeof connectionLines>[0]["projectOpening"]>;
    /** Optional synthetic setup uses the existing area before any connection is admitted. */
    readonly prepare?: (area: Area) => Promise<void>;
  };
} = {}): Promise<Omit<Application, "close"> & { readonly close: () => Promise<CleanupReport>; readonly connections: ReturnType<typeof connectionLines> | undefined }> {
  const account = connectionAccount(process.env["EF_NOTES_PROFILE"]);
  const orm = await openDatabase(directory);
  let connections: ReturnType<typeof connectionLines> | undefined;
  let output: ReturnType<typeof connectionOutput> | undefined;
  let notes: ReturnType<typeof notesIn>;
  let hostPorts: ReturnType<typeof faulty>;
  let hostOptions: Parameters<typeof openHost>[0];
  try {
    const stored = notesIn(orm);
    let noteRevision = 0;
    notes = { list: stored.list, add: async (input: Parameters<typeof stored.add>[0]) => {
      const result = await stored.add(input);
      const revision = ++noteRevision;
      const items = await stored.list();
      if (revision === noteRevision) connections?.publish({ kind: "notes", items }, local.id);
      return result;
    } };
    const change = process.env["NOTES_APP"];
    const ports = killing({ storage: pluginStorage(orm), files: pluginFiles(directory, orm) }, process.env["NOTES_KILL"]);
    hostPorts = faulty({ history: pluginHistory(orm), files: ports.files }, process.env["NOTES_FAULT"]);
    hostOptions = {
      storage: ports.storage,
      ...hostPorts,
      capabilities: ((base: Capabilities) => options.testProject === undefined ? base : options.testProject.capabilities(base))(applicationCapabilities(notes, change, async (_id, input, origin) => {
        if (!isObject(input) || typeof input.title !== "string") throw new TypeError("invalid notification");
        if (origin.signal.aborted) throw new Error("cancelled");
        const data: PageData = { kind: "notification", title: input.title,
          ...(input.open !== undefined && isObject(input.open) && typeof input.open.target === "string" && input.open.input !== undefined
            ? { open: { target: input.open.target, input: input.open.input } } : {}),
        };
        connections?.publish(data, input.to === "me" ? origin.subject.id : local.id);
        return null;
      })),
      events: [noteSaved],
      rights: (options.rights ?? ((base: Rights) => base))(applicationRights(local.id, change)),
      secrets: secretStore(orm, directory),
      network: { allow: (process.env["NOTES_ALLOW"] ?? "").split(",").filter(origin => origin !== "") },
    };
  } catch (error) {
    return await releaseAfterFailure(orm, error);
  }
  let host: Awaited<ReturnType<typeof openHost>>;
  try { host = await openHost(hostOptions); }
  catch (error) {
    // Host construction rejects only after its build scope unwinds. An aggregate
    // retains uncertainty about cleanup and has no Host handle to retry.
    if (error instanceof AggregateError) throw new StartupCleanupUnresolved(error, orm);
    return await releaseAfterFailure(orm, error);
  }
  const closeOwned = applicationCloser({ before: async () => {
    const report = await (connections?.close() ?? Promise.resolve({ complete: true, settled: true, debts: [] }));
    if (report.complete && report.settled) output?.close();
    return requireComplete(report);
  }, host: async () => requireComplete(await host.close()), database: () => closeDatabase(orm) });
  let borrowedLive = true;
  const close = () => { borrowedLive = false; return closeOwned(); };
  try {
    const area = await host.area("notes");
    await options.testProject?.prepare?.(area);
    // Synthetic failure point for observing the existing Host and SQLite owners.
    if (process.env["NOTES_FAULT"] === "startup-after-area") throw new Error("notes-test-startup-after-area");
    output = options.connections === true ? connectionOutput(process.stdout, () => {
      process.exitCode = 1; void connections?.close(); process.stdin.destroy();
    }) : undefined;
    const claims = output === undefined ? undefined : claimPolicy(hostPorts.files);
    connections = output === undefined ? undefined : connectionLines({ area, by: account,
      display: { ordinaryDraftFields: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }] },
      ...(options.testProject === undefined ? {} : { projectOpening: options.testProject.opening }),
      send: output.send,
      ...(claims === undefined ? {} : { assets: { ...claims.assets, write: output.settled }, claims: claims.claims }),
    });
    if (account.id === local.id) connections?.publish({ kind: "notes", items: await notes.list() }, local.id);
    const files: Pick<PluginFiles, "read"> = Object.freeze({ read: (file: Parameters<PluginFiles["read"]>[0], signal: AbortSignal) => {
      if (!borrowedLive) return Promise.reject(new PluginFileUnavailable());
      return hostPorts.files.read(file, signal);
    } });
    options.borrow?.(Object.freeze({ area, files }));
    return { notes, host, area, close, connections };
  } catch (error) {
    let report: CleanupReport;
    try { report = await close(); } catch (cleanupFailure) { throw new StartupCleanupPending(error, close, cleanupFailure); }
    if (!report.complete || !report.settled) throw new StartupCleanupPending(error, close);
    throw error;
  }
}
