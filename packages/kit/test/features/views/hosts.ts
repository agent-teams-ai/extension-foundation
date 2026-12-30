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
      const component = document.createElement("div")
      component.slot = element.name
      const content = component.attachShadow({ mode: "open" })
      const input = kind === "field" ? document.createElement("input") : undefined
      let onChange
      input?.addEventListener("input", () => onChange(input.value))
      const entry = { kind, element, content, presentation: undefined }
      drawn.push(entry)
      return {
        element, content,
        show(props) {
          if (input) {
            entry.presentation = { value: props.value, transition: props.editTransition ?? null,
              marked: Object.hasOwn(props, "editTransition"),
              leaked: ["intent", "onReady", "mode"].some(key => Object.hasOwn(props, key)) }
            onChange = props.onChange
            if (input.getRootNode() !== content) content.append(input)
            input.value = props.value
          }
          // Beside the slot it stands for: a child of the element whose shadow tree has the slot.
          const stands = element.getRootNode().host
          if (component.parentNode !== stands) stands.append(component)
        },
        close() { component.remove() },
      }
    },
  }
  export function place() { const element = document.createElement("div"); shadow.append(element); return element }
  export { outside, shadow }
`
