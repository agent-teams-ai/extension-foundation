interface Match { readonly field: string; readonly match: string }
interface Edit { readonly match: string; readonly text: string }

/** Only ordinary user edits live here. No server values, secrets, calls or permissions. */
export function draftMemory() {
  const edits = new Map<string, Edit>();
  return {
    remember: (slot: string, match: string | undefined, text: string): void => {
      if (match === undefined || text.length > 65536) { edits.delete(slot); return; }
      if (!edits.has(slot) && edits.size >= 32) return;
      edits.set(slot, { match, text });
    },
    restore: (slot: string, offered: readonly Match[] | undefined): string | undefined => {
      // The initial author default has no authorization metadata. Keep an edit
      // suspended until the new connection supplies its own authorized frame.
      if (offered === undefined) return undefined;
      const fields = offered.filter(item => item.field === "/text");
      const edit = edits.get(slot);
      if (fields.length === 1 && edit?.match === fields[0]!.match) return edit.text;
      edits.delete(slot);
      return undefined;
    },
  };
}
