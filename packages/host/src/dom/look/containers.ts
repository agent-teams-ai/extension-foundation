import type { CardProps, DrawnComponent, FormProps, ListProps, SectionProps, ThemeSource } from "@extension-foundation/core/ui"
import { withTheme } from "./layout.ts"

export function section(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("section")
  element.className = "plugin-look plugin-look-section"
  const title = document.createElement("h3"), hint = document.createElement("p"), content = document.createElement("div")
  element.append(title, hint, content)
  return withTheme<SectionProps>(theme, element, props => {
    title.textContent = props.title; element.setAttribute("aria-label", props.title)
    hint.textContent = props.hint ?? ""; hint.hidden = props.hint === undefined
  }, content)
}

export function card(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("article")
  element.className = "plugin-look plugin-look-card"
  const heading = document.createElement("h3"), title = document.createElement("span"), button = document.createElement("button")
  button.type = "button"; heading.append(title, button)
  const content = document.createElement("div")
  element.append(heading, content)
  let press: (() => void) | undefined, listening = false
  const click = () => { press?.() }
  const draw = withTheme<CardProps>(theme, element, props => {
    press = props.onPress; element.setAttribute("aria-label", props.title)
    title.textContent = props.title; button.textContent = props.title
    title.hidden = press !== undefined; button.hidden = press === undefined
  }, content)
  return { element, content,
    show: props => { draw.show(props); if (!listening) { button.addEventListener("click", click); listening = true } },
    close: () => { if (listening) {button.removeEventListener("click", click);} listening = false; press = undefined; draw.close() },
  }
}

export function list(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("section")
  element.className = "plugin-look plugin-look-list"
  const content = document.createElement("div"), empty = document.createElement("p"), more = document.createElement("button")
  content.className = "plugin-look-list-content"; empty.className = "plugin-look-list-empty"
  more.type = "button"; more.textContent = "More"
  element.append(content, empty, more)
  let next: (() => void) | undefined, listening = false
  const click = () => { next?.() }
  const draw = withTheme<ListProps>(theme, element, props => {
    element.setAttribute("aria-label", props.label); empty.textContent = props.empty ?? ""
    next = props.onMore; more.hidden = next === undefined
  }, content)
  return { element, content,
    show: props => { draw.show(props); if (!listening) { more.addEventListener("click", click); listening = true } },
    close: () => { if (listening) {more.removeEventListener("click", click);} listening = false; next = undefined; draw.close() },
  }
}

export function form(theme: ThemeSource): DrawnComponent {
  const element = document.createElement("form")
  element.className = "plugin-look plugin-look-form"
  const content = document.createElement("div"), error = document.createElement("p"), button = document.createElement("button")
  const waiting = document.createElement("span")
  waiting.setAttribute("aria-hidden", "true")
  error.setAttribute("role", "alert"); button.type = "submit"
  element.append(content, error, button, waiting)
  let submit: (() => void) | undefined, listening = false
  const run = (event: Event) => { event.preventDefault(); if (!button.disabled) {submit?.()} }
  const draw = withTheme<FormProps>(theme, element, props => {
    submit = props.onSubmit; button.textContent = props.submitLabel; button.disabled = props.busy === true
    waiting.textContent = props.busy === true ? " …" : ""
    element.setAttribute("aria-label", props.submitLabel); element.setAttribute("aria-busy", props.busy === true ? "true" : "false")
    error.textContent = props.error ?? ""; error.hidden = props.error === undefined
  }, content)
  return { element, content,
    show: props => { draw.show(props); if (!listening) { element.addEventListener("submit", run); listening = true } },
    close: () => { if (listening) {element.removeEventListener("submit", run);} listening = false; submit = undefined; draw.close() },
  }
}
