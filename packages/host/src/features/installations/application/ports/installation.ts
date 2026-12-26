import type { Json } from "@extension-foundation/core"

export interface PluginKey {
  readonly area: string
  readonly plugin: string
}
export interface Subject {
  readonly kind: "person" | "agent" | "service"
  readonly id: string
  readonly for?: string
}
export interface Installation {
  readonly key: PluginKey
  readonly revision: number
  readonly version: string
  readonly digest: string
  readonly source: string
  readonly enabled: boolean
  readonly runsAs: Subject
}
export interface Choices {
  readonly revision: number
  readonly picked: { readonly [target: string]: string }
  readonly order: { readonly [target: string]: readonly string[] }
}
export interface StateRef {
  readonly key: PluginKey
  readonly state: string
  readonly subject: Subject
  readonly itemKey?: Json
}
export interface StateValue {
  readonly revision: number
  readonly value: Json
  readonly activity: string | undefined
}
export interface ObjectId {
  readonly type: string
  readonly id: readonly string[]
}
