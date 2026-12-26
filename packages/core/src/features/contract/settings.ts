import type { Static, TSchema } from "typebox";
import { described, frozenCopy } from "./descriptors.ts";
// --- settings and secrets
export interface Secret { readonly secret: true }
export const secret: (o: { title: string; sendTo: readonly (string | { setting: string })[]; for?: "person" | "everyone" }) => Secret = ({ title, sendTo, for: whose = "person" }) => described({ kind: "secret", secret: true, title, sendTo: frozenCopy(sendTo), for: whose })
export interface SettingValue<V> { readonly setting: true; readonly v?: V }
export const setting: <S extends TSchema>(schema: S, o: { title: string; default: Static<S>; for?: "person" | "everyone" }) => SettingValue<Static<S>> = (schema, { title, default: initial, for: whose = "person" }) => described({ kind: "setting", setting: true, schema, title, default: frozenCopy(initial), for: whose })
export interface Settings<S> { readonly settingsOf: true; readonly s?: S }
export const defineSettings: <const S extends Record<string, Secret | SettingValue<any>>>(s: S) => Settings<S> = (settings) => described({
  kind: "settings",
  settingsOf: true,
  s: Object.freeze(Object.fromEntries(Object.entries(settings).map(([name, entry]) => [name, described({ ...entry, kind: "secret" in entry ? "secret" : "setting", name })]))),
})
export type SecretHeader = { readonly secret: Secret; readonly prefix?: string }
