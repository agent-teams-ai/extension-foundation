/** Suggested accelerators are hints. The application reserves its own keys. */
export function matchesShortcut(suggestion: string, event: { readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean; readonly shiftKey: boolean }): boolean {
  const parts = suggestion.toLowerCase().split("+");
  const key = parts.pop();
  if (key === undefined || key.length !== 1 || parts.some(part => !["mod", "ctrl", "meta", "shift", "alt"].includes(part)) || new Set(parts).size !== parts.length) return false;
  const mod = parts.includes("mod");
  return event.key.toLowerCase() === key &&
    (mod ? event.ctrlKey !== event.metaKey : event.ctrlKey === parts.includes("ctrl") && event.metaKey === parts.includes("meta")) &&
    event.altKey === parts.includes("alt") && event.shiftKey === parts.includes("shift");
}
