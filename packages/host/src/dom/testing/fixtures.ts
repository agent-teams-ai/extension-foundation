import type { Kind } from "@extension-foundation/core/ui"

export const kinds: readonly Kind[] = ["stack", "row", "text", "action", "field", "list", "section", "card", "form", "tabs", "table", "image", "status"]
export const sample = "Long right-to-left sample ".repeat(12)

export interface Fixture {
  readonly props: object
  readonly content: boolean
  readonly calls: () => number
}
export function fixture(kind: Kind): Fixture {
  let count = 0
  const call = () => { count += 1 }
  const base = (): object => {
    switch (kind) {
      case "stack": case "row": case "text": return {}
      case "action": return { label: sample, onPress: call }
      case "field": return { type: "text", label: sample, value: "", onChange: call }
      case "list": return { label: sample, empty: "Empty", onMore: call }
      case "section": return { title: sample, hint: "Hint" }
      case "card": return { title: sample, onPress: call }
      case "form": return { submitLabel: sample, onSubmit: call }
      case "tabs": return { items: [{ id: "one", label: "One" }, { id: "two", label: "Two" }], value: "one", onChange: call }
      case "table": return { label: sample, columns: [{ id: "name", label: "Name" }], rows: [{ id: "one", cells: { name: sample } }], onRowPress: call }
      case "image": return { source: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", label: sample }
      case "status": return { label: sample, progress: 0.5 }
    }
  }
  return { props: base(), content: ["stack", "row", "text", "list", "section", "card", "form", "tabs"].includes(kind), calls: () => count }
}
