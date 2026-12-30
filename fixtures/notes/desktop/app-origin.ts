/** Only these application-owned build outputs are available at the Notes origin. */
export const notesDocument = "notes://app/index.html";
export const notesRenderer = "notes://app/renderer.js";

export function notesResource(method: string, url: string): "index.html" | "renderer.js" | undefined {
  if (method !== "GET") return undefined;
  if (url === notesDocument) return "index.html";
  if (url === notesRenderer) return "renderer.js";
  return undefined;
}

/** URL identity is exact, including the absence of query and fragment delimiters. */
export function sameNotesDocument(actual: string): boolean {
  return actual === notesDocument;
}
