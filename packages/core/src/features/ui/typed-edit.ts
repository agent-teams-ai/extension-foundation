/** Tokens belong to exactly one field mount and are never sent over a transport. */
declare class EditReceipt { private readonly editReceipt: void }
declare class ResetIntent { private readonly resetIntent: void }
export type { EditReceipt, ResetIntent }
export type EditIntent =
  | { readonly kind: "ack"; readonly receipt: EditReceipt }
  | { readonly kind: "reset"; readonly reset: ResetIntent }
export interface EditRender { readonly value: string; readonly transition: "ack" | "reset" | "unchanged" }
export interface EditControls { readonly reset: () => ResetIntent }

/** Page-local authority shared by renderers. */
export interface TypedEdit extends EditControls {
  readonly change: (value: string) => EditReceipt
  readonly render: (value: string, intent?: EditIntent) => EditRender
  readonly close: () => void
}

export function createTypedEdit(initial: string): TypedEdit {
  const issued = new WeakMap<object, { readonly order: number; readonly kind: "ack" | "reset" }>()
  let current = initial
  let sequence = 0
  let applied = 0
  let closed = false
  const live = () => { if (closed) throw new Error("typed edit is closed") }
  return {
    change(value) {
      live()
      const receipt = Object.freeze({}) as EditReceipt
      issued.set(receipt, { order: ++sequence, kind: "ack" })
      current = value
      return receipt
    },
    reset() {
      live()
      const reset = Object.freeze({}) as ResetIntent
      issued.set(reset, { order: ++sequence, kind: "reset" })
      return reset
    },
    render(value, intent) {
      live()
      if (intent !== undefined) {
        const token = intent.kind === "ack" ? intent.receipt : intent.reset
        const entry = issued.get(token)
        if (entry !== undefined && entry.kind === intent.kind && entry.order === sequence && entry.order > applied) {
          applied = entry.order
          current = value
          return { value: current, transition: intent.kind }
        }
      } else if (sequence === applied) current = value
      return { value: current, transition: "unchanged" }
    },
    close() { closed = true },
  }
}
