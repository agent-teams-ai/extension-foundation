import { fileURLToPath } from "node:url";

/** Compare local document identities, not URL serialization or filesystem aliases. */
export function sameLocalFileUrl(actual: string, expected: string, windows = process.platform === "win32"): boolean {
  const path = (value: string): string | undefined => {
    try {
      const url = new URL(value);
      // Even empty query/fragment delimiters change the document identity.
      if (url.protocol !== "file:" || url.hostname !== "" || url.href.includes("?") || url.href.includes("#")) { return undefined; }
      const result = fileURLToPath(url, { windows });
      return result.includes("\0") ? undefined : result;
    } catch {
      return undefined;
    }
  };
  const actualPath = path(actual);
  return actualPath !== undefined && actualPath === path(expected);
}
