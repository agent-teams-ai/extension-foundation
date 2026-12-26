// The key format of `installations`, whose domain other features may not import. Every part ends with "/"
// and never contains one, so a prefix range holds exactly the records below the prefix.
const encoded = (part: string): string => {
  if (part.length === 0 || !part.isWellFormed()) {
    throw new TypeError("a key part must be non-empty well formed text")
  }
  return `${encodeURIComponent(part)}/`
}

export const recordKey = (...parts: readonly string[]): string => parts.map(encoded).join("")

/** `from <= key < to` holds exactly the keys that start with the prefix: "0" follows "/". */
export const prefixRange = (prefix: string): { readonly from: string; readonly to: string } => ({
  from: prefix,
  to: `${prefix.slice(0, -1)}0`,
})
