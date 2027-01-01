import { randomUUID } from "node:crypto";
import type { MikroORM } from "@mikro-orm/sqlite";
import { withDatabase } from "./orm.ts";
import { Note } from "./entities.ts";

export interface NoteInput {
  readonly project: string;
  readonly title: string;
  readonly text: string;
}
export interface Notes {
  readonly add: (note: NoteInput) => Promise<{ readonly id: string }>;
  readonly list: () => Promise<readonly (NoteInput & { readonly id: string })[]>;
}

/** Every call uses its own entity manager, so no identity map outlives a call. */
export function notesIn(orm: MikroORM): Notes {
  return {
    add: ({ project, title, text }) => withDatabase(orm, async () => {
      const id = randomUUID();
      await orm.em.fork().insert(Note, { id, project, title, text });
      return { id };
    }),
    list: () => withDatabase(orm, async () => {
      const rows = await orm.em.fork().find(Note, {}, { orderBy: { id: "asc" } });
      return rows.map(({ id, project, title, text }) => ({ id, project, title, text }));
    }),
  };
}
