import type { EffectKind, Json, Problem } from "@extension-foundation/core"

/** A value is one response, even when it is an array or has a field named `code`. */
export type TrialResponse = { readonly value: Json } | { readonly refusal: string }
export type TrialAnswerPlan = TrialResponse | { readonly sequence: readonly TrialResponse[] }
export type TrialAction =
  | { readonly call: string; readonly input: Json; readonly expect?: string }
  | { readonly emit: string; readonly data: Json; readonly expect?: string }
  | { readonly after: string; readonly expect?: string }
export interface TrialPlan {
  readonly answers: Readonly<Record<string, TrialAnswerPlan>>
  readonly settings: Readonly<Record<string, Json>>
  readonly permissions: "yes" | "ask"
  /** Absent means run each own operation and schedule once. An empty list means no steps. */
  readonly steps?: readonly TrialAction[]
}
export interface TrialQuestion {
  readonly target: string
  readonly effect: EffectKind
  readonly object: Json
  readonly sends?: readonly string[]
}
export interface TrialStep {
  readonly ok: boolean
  readonly at: string
  readonly value?: Json
  readonly code?: string
  readonly fix?: string
  readonly detail?: Json
  readonly questions: readonly TrialQuestion[]
  readonly capabilities: readonly { readonly id: string; readonly input: Json; readonly answered: "plan" | "sample" }[]
  readonly state: readonly { readonly state: string; readonly value: Json }[]
  readonly diagnostics: readonly Json[]
}
export interface TrialAnswer {
  readonly ok: boolean
  readonly complete: boolean
  readonly problems: readonly Problem[]
  readonly warnings: readonly Problem[]
  readonly steps: readonly TrialStep[]
  readonly omitted: { readonly steps: number; readonly entries: number }
  readonly profile: "trusted-local-project"
  readonly permissions: "simulated-session" | "ask"
}
