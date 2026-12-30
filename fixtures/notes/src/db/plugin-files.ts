import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { MikroORM } from "@mikro-orm/sqlite";
import { pluginResourceLimit, snapshotPackage, validateResourceTuple, verifiedResource } from "@extension-foundation/host";
import type { PluginFiles } from "@extension-foundation/host";
import { databaseOwner, withDatabase } from "./orm.ts";

function inside(directory: string, path: string): string {
  const local = relative(directory, resolve(directory, path));
  if (local === "" || local === ".." || local.startsWith(".." + sep) || isAbsolute(local)) {
    throw new TypeError("not a file of the plugin: " + path);
  }
  return local;
}
const missing = (error: unknown): boolean => error instanceof Error && "code" in error && error.code === "ENOENT";
async function present(path: string): Promise<boolean> {
  try { await stat(path); return true; } catch (error) { if (missing(error)) return false; throw error; }
}

// One digest mutation at a time per database lifetime, without a waiting queue.
const mutations = new WeakMap<MikroORM, Map<string, { readonly kind: "put" | "remove"; readonly pending: Promise<void> }>>();
export function pluginFiles(data: string, orm: MikroORM): PluginFiles {
  const owner = databaseOwner(orm);
  const root = resolve(data, "plugins");
  const busy = mutations.get(orm) ?? new Map<string, { readonly kind: "put" | "remove"; readonly pending: Promise<void> }>();
  mutations.set(orm, busy);
  const directoryOf = (digest: string): string => {
    const name = /^sha256:([0-9a-f]{64})$/u.exec(digest)?.[1];
    if (name === undefined) throw new TypeError("not a digest: " + digest);
    return join(root, name);
  };
  const run = <A>(work: () => Promise<A>): Promise<A> => {
    if (databaseOwner(orm) !== owner) throw new Error("database writer fenced");
    return withDatabase(orm, work);
  };
  const mutate = (digest: string, kind: "put" | "remove", work: () => Promise<void>): Promise<void> => {
    const active = busy.get(digest);
    if (active !== undefined) {
      if (active.kind === kind) return active.pending;
      return Promise.reject(Object.assign(new Error("plugin file mutation busy"), { code: "resource-busy", retry: "later" }));
    }
    const pending = run(work);
    busy.set(digest, { kind, pending });
    void pending.then(() => busy.delete(digest), () => busy.delete(digest));
    return pending;
  };
  return {
    async put(contents) {
      // Authenticate and detach before the first await, including executable bytes.
      const snapshot = snapshotPackage(contents);
      const target = directoryOf(snapshot.digest);
      const entries = [...snapshot.files].map(([path, bytes]) => [inside(target, path), bytes] as const);
      await mutate(snapshot.digest, "put", async () => {
        if (!await present(target)) {
          await mkdir(root, { recursive: true });
          const temporary = await mkdtemp(join(root, ".put-"));
          try {
            for (const [path, bytes] of entries) {
              await mkdir(dirname(join(temporary, path)), { recursive: true });
              await writeFile(join(temporary, path), bytes);
            }
            await writeFile(join(temporary, "package.json"), JSON.stringify({ type: "module" }));
            await rename(temporary, target);
          } catch (error) {
            if (!await present(target)) throw error;
          } finally { await rm(temporary, { recursive: true, force: true }); }
        }
        // Executable publication may survive an interruption without resource rows.
        // That state is unavailable until a later explicit verified put. The rows
        // alone never authorize a failed installation or a removed source.
        const db = await orm.em.getConnection().getNativeClient();
        const publish = db.transaction(() => {
          db.prepare("DELETE FROM resource_file WHERE digest = ?").run(snapshot.digest);
          const insert = db.prepare("INSERT INTO resource_file (digest, path, file_digest, size, bytes) VALUES (?, ?, ?, ?, ?)");
          for (const file of snapshot.manifest.files) {
            if (file.size <= pluginResourceLimit) insert.run(snapshot.digest, file.path, file.digest, file.size, Buffer.from(snapshot.files.get(file.path)!));
          }
          db.prepare("INSERT OR IGNORE INTO resource_package (digest) VALUES (?)").run(snapshot.digest);
        });
        publish();
      });
    },
    async read(file, signal) {
      const request = { ...file };
      validateResourceTuple(request, signal);
      return run(async () => {
        const db = await orm.em.getConnection().getNativeClient();
        // The BLOB guard bounds returned application payload copies, not SQLite's native memory.
        const row: unknown = db.prepare("SELECT f.bytes FROM resource_file f JOIN resource_package p ON p.digest = f.digest WHERE f.digest = ? AND f.path = ? AND f.file_digest = ? AND f.size = ? AND CASE WHEN typeof(f.bytes) = 'blob' THEN length(f.bytes) ELSE NULL END = ? AND f.size <= ?")
          .get(request.packageDigest, request.path, request.fileDigest, request.size, request.size, pluginResourceLimit);
        const bytes = typeof row === "object" && row !== null && "bytes" in row && row.bytes instanceof Uint8Array ? row.bytes : undefined;
        return verifiedResource(request, bytes, signal);
      });
    },
    async load(digest, path) {
      const directory = directoryOf(digest);
      return import(pathToFileURL(join(directory, inside(directory, path))).href);
    },
    async remove(digest) {
      const target = directoryOf(digest);
      await mutate(digest, "remove", async () => {
        const db = await orm.em.getConnection().getNativeClient();
        // Revoke the resource rows first. A crash may leave an orphaned executable,
        // but it cannot turn that pathname into a resource fallback.
        db.transaction(() => {
          db.prepare("DELETE FROM resource_package WHERE digest = ?").run(digest);
          db.prepare("DELETE FROM resource_file WHERE digest = ?").run(digest);
        })();
        const trash = join(root, ".remove-" + randomUUID());
        try { await rename(target, trash); } catch (error) { if (missing(error)) return; throw error; }
        await rm(trash, { recursive: true, force: true });
      });
    },
  };
}
