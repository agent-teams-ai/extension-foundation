import type { ViewSnapshot } from "@extension-foundation/core";

type Draft = ViewSnapshot<{ readonly text: string }>;
export function draftMatch(snapshot: Draft): string | undefined {
  const fields = snapshot.drafts?.filter(field => field.field === "/text");
  return fields?.length === 1 && fields[0]!.match !== "" ? fields[0]!.match : undefined;
}

/** The hint is a local readiness/equality check, never operation authority. */
export function draftSave(read: () => Draft, expected: string | undefined, edited: string | undefined, write: (text: string) => Promise<unknown>) {
  return {
    disabled: expected === undefined,
    press: async (): Promise<boolean> => {
      if (expected === undefined) return false;
      const current = read();
      if (draftMatch(current) !== expected) return false;
      await write(edited ?? current.value.text);
      return true;
    },
  };
}
