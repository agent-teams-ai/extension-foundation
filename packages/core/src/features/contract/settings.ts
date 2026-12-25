import type { Static, TSchema } from "typebox";
// --- settings and secrets
export interface Secret { readonly secret: true }
export declare const secret: (o: { title: string; sendTo: readonly (string | { setting: string })[]; for?: "person" | "everyone" }) => Secret
export interface SettingValue<V> { readonly setting: true; readonly v?: V }
export declare const setting: <S extends TSchema>(schema: S, o: { title: string; default: Static<S>; for?: "person" | "everyone" }) => SettingValue<Static<S>>
export interface Settings<S> { readonly s?: S }
export declare const defineSettings: <const S extends Record<string, Secret | SettingValue<any>>>(s: S) => Settings<S>
export type SecretHeader = { readonly secret: Secret; readonly prefix?: string }
