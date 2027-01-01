import { realpath } from "node:fs/promises";
import { notesDocument, sameNotesDocument } from "../desktop/app-origin.ts";

/** Resolve only the trusted installed application root, before launching Electron. */
export async function desktopDocument(application: string): Promise<{ readonly root: string; readonly url: string }> {
  const root = await realpath(application);
  return { root, url: notesDocument };
}

export function rendererUrlState(actual: string, expected: string): "expected" | "pending" | "unexpected" {
  if (sameNotesDocument(expected) && sameNotesDocument(actual)) return "expected";
  return actual === "" || actual === "about:blank" ? "pending" : "unexpected";
}
