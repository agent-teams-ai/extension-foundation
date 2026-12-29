import { openHost, PluginFileUnavailable } from "@extension-foundation/host";
import type { Area, PluginFiles } from "@extension-foundation/host";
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

/** The database, the Host over it and the area of this application; `close` closes all, once. */
export async function openApplication(directory: string, options: {
  readonly connections?: boolean;
  readonly borrow?: (value: TestApplicationBorrow) => void;
} = {}): Promise<Application & { readonly connections: ReturnType<typeof connectionLines> | undefined }> {
  const account = connectionAccount(process.env["EF_NOTES_PROFILE"]);
  const orm = await openDatabase(directory);
  const stored = notesIn(orm);
  let connections: ReturnType<typeof connectionLines> | undefined;
  let noteRevision = 0;
  const notes = { list: stored.list, add: async (input: Parameters<typeof stored.add>[0]) => {
    const result = await stored.add(input);
    const revision = ++noteRevision;
    const items = await stored.list();
    if (revision === noteRevision) connections?.publish({ kind: "notes", items }, local.id);
    return result;
  } };
  const change = process.env["NOTES_APP"];
  const ports = killing({ storage: pluginStorage(orm), files: pluginFiles(directory, orm) }, process.env["NOTES_KILL"]);
  const hostPorts = faulty({ history: pluginHistory(orm), files: ports.files }, process.env["NOTES_FAULT"]);
  const host = await openHost({
    storage: ports.storage,
    ...hostPorts,
    capabilities: applicationCapabilities(notes, change, async (_id, input, origin) => {
      if (!isObject(input) || typeof input.title !== "string") throw new TypeError("invalid notification");
      if (origin.signal.aborted) throw new Error("cancelled");
      const data: PageData = { kind: "notification", title: input.title,
        ...(input.open !== undefined && isObject(input.open) && typeof input.open.target === "string" && input.open.input !== undefined
          ? { open: { target: input.open.target, input: input.open.input } } : {}),
      };
      connections?.publish(data, input.to === "me" ? origin.subject.id : local.id);
      return null;
    }),
    events: [noteSaved],
    rights: applicationRights(local.id, change),
    secrets: secretStore(orm, directory),
    network: { allow: (process.env["NOTES_ALLOW"] ?? "").split(",").filter(origin => origin !== "") },
  });
  const area = await host.area("notes");
  const output = options.connections === true ? connectionOutput(process.stdout, () => {
    process.exitCode = 1; void connections?.close(); process.stdin.destroy();
  }) : undefined;
  const claims = output === undefined ? undefined : claimPolicy(hostPorts.files);
  connections = output === undefined ? undefined : connectionLines({ area, by: account,
    display: { ordinaryDraftFields: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }] },
    send: output.send,
    ...(claims === undefined ? {} : { assets: { ...claims.assets, write: output.settled }, claims: claims.claims }),
  });
  if (account.id === local.id) connections?.publish({ kind: "notes", items: await notes.list() }, local.id);
  const closeOwned = applicationCloser({ before: async () => {
    const report = await (connections?.close() ?? Promise.resolve({ complete: true, settled: true, debts: [] }));
    if (report.settled) output?.close();
    return report;
  },
    host: host.close, database: () => closeDatabase(orm),
  });
  let borrowedLive = true;
  const close = () => { borrowedLive = false; return closeOwned(); };
  const files: Pick<PluginFiles, "read"> = Object.freeze({ read: (file: Parameters<PluginFiles["read"]>[0], signal: AbortSignal) => {
    if (!borrowedLive) return Promise.reject(new PluginFileUnavailable());
    return hostPorts.files.read(file, signal);
  } });
  try { options.borrow?.(Object.freeze({ area, files })); }
  catch (error) { await close(); throw error; }
  return { notes, host, area, close, connections };
}
