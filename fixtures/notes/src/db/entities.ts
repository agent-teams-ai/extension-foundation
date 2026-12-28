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

/** One line of the history of plugins; `seq` is the order of appending, `line` is JSON text. */
const HistoryRowSchema = defineEntity({
  name: "HistoryRow",
  tableName: "history_row",
  properties: {
    seq: p.integer().primary(),
    id: p.string().unique(),
    area: p.string().index(),
    line: p.text(),
  },
});
export class HistoryRow extends HistoryRowSchema.class {}
HistoryRowSchema.setClass(HistoryRow);

/** A secret of a plugin; `value` is sealed. */
const SecretSchema = defineEntity({
  name: "Secret",
  tableName: "secret",
  properties: {
    ref: p.string().primary(),
    value: p.text(),
  },
});
export class Secret extends SecretSchema.class {}
SecretSchema.setClass(Secret);

/** One record of the plugin Host; `value` is JSON text. */
const PluginRecordSchema = defineEntity({
  name: "PluginRecord",
  tableName: "plugin_record",
  properties: {
    kind: p.string().primary(),
    key: p.string().primary(),
    revision: p.integer(),
    value: p.text(),
    condition: p.string().default(""),
    writer: p.string().default(""),
    deleted: p.boolean().default(false),
  },
});
export class PluginRecord extends PluginRecordSchema.class {}
PluginRecordSchema.setClass(PluginRecord);
