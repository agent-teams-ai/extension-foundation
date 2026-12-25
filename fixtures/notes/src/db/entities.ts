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

/** One record of the plugin Host; `value` is JSON text. */
const PluginRecordSchema = defineEntity({
  name: "PluginRecord",
  tableName: "plugin_record",
  properties: {
    kind: p.string().primary(),
    key: p.string().primary(),
    revision: p.integer(),
    value: p.text(),
  },
});
export class PluginRecord extends PluginRecordSchema.class {}
PluginRecordSchema.setClass(PluginRecord);
