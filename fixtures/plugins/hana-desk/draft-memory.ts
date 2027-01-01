interface Match { readonly field: string; readonly match: string }
interface Edit { readonly match: string; readonly text: string; readonly revision: number; readonly confirmed?: boolean }

/** Only ordinary user edits live here. No server values, secrets, calls or permissions. */
export function draftMemory() {
  const edits = new Map<string, Edit>();
  let revision = 0;
  return {
    remember: (slot: string, match: string | undefined, text: string): number => {
      const next = ++revision;
      if (match === undefined || text.length > 65536) { edits.delete(slot); return next; }
      if (!edits.has(slot) && edits.size >= 32) return next;
      edits.set(slot, { match, text, revision: next });
      return next;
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
    revision: (slot: string, match: string | undefined): number | undefined => {
      const edit = edits.get(slot);
      return match !== undefined && edit?.match === match ? edit.revision : undefined;
    },
    confirm: (slot: string, saved: number | undefined): void => {
      const edit = edits.get(slot);
      if (saved !== undefined && edit?.revision === saved) edits.set(slot, { ...edit, confirmed: true });
    },
    confirmed: (slot: string, saved: number | undefined): boolean => {
      const edit = edits.get(slot);
      return saved !== undefined && edit?.revision === saved && edit.confirmed === true;
    },
    forget: (slot: string, saved: number | undefined): void => {
      if (saved !== undefined && edits.get(slot)?.revision === saved) edits.delete(slot);
    },
  };
}
