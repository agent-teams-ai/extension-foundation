// Given to the bundle of the plugin in place of these functions, so that importing its files does nothing.
export const effects: string[] = []

const refuse = (name: string) => (): Promise<never> => {
  effects.push(name)
  return new Promise<never>(() => {})
}
const timer = (name: string) => (): number => {
  effects.push(name)
  return 0
}

const fetchNothing = refuse("fetch")
const timeoutNothing = timer("setTimeout")
const intervalNothing = timer("setInterval")

export {
  fetchNothing as fetch, fetchNothing as "globalThis.fetch",
  timeoutNothing as setTimeout, timeoutNothing as "globalThis.setTimeout",
  intervalNothing as setInterval, intervalNothing as "globalThis.setInterval",
}
