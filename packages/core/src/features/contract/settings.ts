import type { Static, TSchema } from "typebox";
import { described, frozenCopy } from "./descriptors.ts";
// --- settings and secrets
export interface Secret { readonly secret: true }
export const secret: (o: { title: string; sendTo: readonly (string | { setting: string })[]; for?: "person" | "everyone"; publicType?: true }) => Secret = ({ title, sendTo, for: whose = "person", publicType }) => described({ kind: "secret", secret: true, title, sendTo: frozenCopy(sendTo), for: whose, ...(publicType === true ? { publicType } : {}) })
export interface SettingValue<V> { readonly setting: true; readonly v?: V }
export const setting: <S extends TSchema>(schema: S, o: { title: string; default: Static<S>; for?: "person" | "everyone"; publicType?: true }) => SettingValue<Static<S>> = (schema, { title, default: initial, for: whose = "person", publicType }) => described({ kind: "setting", setting: true, schema, title, default: frozenCopy(initial), for: whose, ...(publicType === true ? { publicType } : {}) })
export interface Settings<S> { readonly settingsOf: true; readonly s?: S }
export const defineSettings: <const S extends Record<string, Secret | SettingValue<any>>>(s: S) => Settings<S> = (settings) => described({
  kind: "settings",
  settingsOf: true,
  s: Object.freeze(Object.fromEntries(Object.entries(settings).map(([name, entry]) => [name, described({ ...entry, kind: "secret" in entry ? "secret" : "setting", name })]))),
})
export type SecretHeader = { readonly secret: Secret; readonly prefix?: string }

/** A value-free public description used only in generated operation contracts. */
export interface SettingsContract<S> { readonly settingsContract: true; readonly s?: S }
export function defineSettingsContract(fields: Readonly<Record<string, "value" | "secret">>): SettingsContract<unknown> {
  if ((Object.values(fields) as readonly unknown[]).some((kind) => kind !== "value" && kind !== "secret")) {throw new TypeError("invalid public settings field")}
  return described({ kind: "settings-contract", settingsContract: true, fields: frozenCopy(fields) })
}
