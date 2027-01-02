import { defineNeeds, defineOperation, definePoint, defineSettings, defineState, menuAction, notify, page, panel, setting, settingsSection, widget } from "@extension-foundation/core";
import { issues, project } from "@notes/app-contract";
import { Type } from "typebox";

const input = Type.Object({ projectId: Type.String() }, { additionalProperties: false });
export const pages = definePoint("hana/desk/pages", { kind: page, input });
export const widgets = definePoint("hana/desk/widgets", { kind: widget, input });
export const panels = definePoint("hana/desk/panels", { kind: panel, input });
export const menus = definePoint("hana/desk/menus", { kind: menuAction, input });
export const sections = definePoint("hana/desk/settings", { kind: settingsSection, input });
export const status = defineState("hana/desk/status", { value: Type.String(), initial: "Desk ready", for: "everyone" });
export const draft = defineState("hana/desk/draft", { key: input, value: Type.Object({ text: Type.String() }), initial: { text: "" }, for: "object", object: project.from({ id: "projectId" }) });
export const saveDraft = defineOperation("hana/desk/save-draft", { input: Type.Object({ projectId: Type.String(), text: Type.String() }), output: Type.Null(), object: "projectId" });
export const create = defineOperation("hana/desk/create", {
  input: Type.Object({ projectId: Type.String({ title: "Project" }), title: Type.String({ title: "Title", minLength: 1 }) }, { additionalProperties: false }),
  output: Type.Object({ id: Type.String() }),
  uses: [issues.create.on({ project: "projectId" })],
});
export const read = defineOperation("hana/desk/read", { input: Type.Object({}), output: Type.String(), readOnly: true });
export const notifyNow = defineOperation("hana/desk/notify", { input, output: Type.Null(), uses: [notify] });
export const nested = defineOperation("hana/desk/nested", { input: Type.Object({ note: Type.Object({ title: Type.String() }) }), output: Type.Null() });
export const settings = defineSettings({ label: setting(Type.String(), { title: "Desk label", default: "Desk", for: "person" }),
  project: setting(Type.String(), { title: "Default project", default: "p1", for: "everyone" }) });
export const viewNeeds = defineNeeds(create, saveDraft, settings);
