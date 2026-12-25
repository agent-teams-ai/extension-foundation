import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { PluginFiles } from "@extension-foundation/host";

/** The path of a plugin file relative to its digest directory; it never leaves that directory. */
function inside(directory: string, path: string): string {
  const local = relative(directory, resolve(directory, path));
  if (local === "" || local === ".." || local.startsWith(".." + sep) || isAbsolute(local)) {
    throw new TypeError("not a file of the plugin: " + path);
  }
  return local;
}

const missing = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

async function present(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}

/**
 * Files of one archive live in `<data>/plugins/<digest>`. A directory appears and
 * disappears by one rename, so a killed process never leaves half of an archive there.
 */
export function pluginFiles(data: string): PluginFiles {
  const root = resolve(data, "plugins");
  const directoryOf = (digest: string): string => {
    const name = /^sha256:([0-9a-f]{64})$/u.exec(digest)?.[1];
    if (name === undefined) throw new TypeError("not a digest: " + digest);
    return join(root, name);
  };
  return {
    async put(digest, files) {
      const target = directoryOf(digest);
      const entries = [...files].map(([path, bytes]) => [inside(target, path), bytes] as const);
      if (await present(target)) return;
      await mkdir(root, { recursive: true });
      const temporary = await mkdtemp(join(root, ".put-"));
      try {
        for (const [path, bytes] of entries) {
          await mkdir(dirname(join(temporary, path)), { recursive: true });
          await writeFile(join(temporary, path), bytes);
        }
        // Built `.js` files load as ESM.
        await writeFile(join(temporary, "package.json"), JSON.stringify({ type: "module" }));
        await rename(temporary, target);
      } catch (error) {
        // Another call may have put the same archive in the meantime.
        if (!await present(target)) throw error;
      } finally {
        await rm(temporary, { recursive: true, force: true });
      }
    },
    async load(digest, path) {
      const directory = directoryOf(digest);
      return import(pathToFileURL(join(directory, inside(directory, path))).href);
    },
    async remove(digest) {
      const target = directoryOf(digest);
      const trash = join(root, ".remove-" + randomUUID());
      try {
        await rename(target, trash);
      } catch (error) {
        // Never put, or removed by another call in the meantime.
        if (missing(error)) return;
        throw error;
      }
      await rm(trash, { recursive: true, force: true });
    },
  };
}
