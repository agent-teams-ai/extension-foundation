// Two Hosts of the drawing port, as scripts of the page.

/** Draws every kind as a plain element with the kind as its name. */
export const flatHost = `
  export const failures = []
  export const host = {
    failed: (error) => failures.push(String(error.message ?? error)),
    create(kind) {
      const element = document.createElement("x-" + kind)
      return { element, content: element, show(props) { if (props.label !== undefined) element.dataset.label = props.label }, close() {} }
    },
  }
  export function place() { return document.getElementById("root") }
`

/** A shadow root: a component leaves a <slot> in it and itself stands outside. */
export const shadowHost = `
  export const failures = []
  export const drawn = []
  const outside = document.getElementById("root")
  const shadow = outside.attachShadow({ mode: "open" })
  export const host = {
    failed: (error) => failures.push(String(error.message ?? error)),
    create(kind) {
      const element = document.createElement("slot")
      element.name = "s" + drawn.length
      const content = document.createElement("div")
      content.slot = element.name
      content.dataset.kind = kind
      const input = kind === "field" ? document.createElement("input") : undefined
      let onChange
      input?.addEventListener("input", () => onChange(input.value))
      drawn.push({ kind, element, content })
      return {
        element, content,
        show(props) {
          if (input) {
            onChange = props.onChange
            if (!input.isConnected) content.append(input)
            input.value = props.value
          }
          if (!content.isConnected) outside.append(content)
        },
        close() { content.remove() },
      }
    },
  }
  export function place() { const element = document.createElement("div"); shadow.append(element); return element }
  export { outside, shadow }
`
