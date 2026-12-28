import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { sameLocalFileUrl } from "../desktop/file-url.ts";

/** Resolve only the trusted installed application root, before launching Electron. */
export async function desktopDocument(application: string): Promise<{ readonly root: string; readonly url: string }> {
  const root = await realpath(application);
  return { root, url: pathToFileURL(join(root, "desktop/out/index.html")).href };
}

export function rendererUrlState(actual: string, expected: string): "expected" | "pending" | "unexpected" {
  if (sameLocalFileUrl(actual, expected)) { return "expected"; }
  return actual === "" || actual === "about:blank" ? "pending" : "unexpected";
}
