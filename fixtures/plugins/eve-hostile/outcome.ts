/** What the Host answered, as one text. */
export const outcome = (answer: { readonly ok: boolean; readonly code?: string; readonly detail?: unknown }) =>
  ({ said: answer.ok ? "done" : `${answer.code} ${JSON.stringify(answer.detail ?? null)}` })
