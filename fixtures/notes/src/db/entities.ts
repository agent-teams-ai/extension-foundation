import { defineEntity, p } from "@mikro-orm/core";

const NoteSchema = defineEntity({
  name: "Note",
  tableName: "note",
  properties: {
    id: p.string().primary(),
    project: p.string(),
    title: p.string(),
    text: p.text(),
  },
});
export class Note extends NoteSchema.class {}
NoteSchema.setClass(Note);
