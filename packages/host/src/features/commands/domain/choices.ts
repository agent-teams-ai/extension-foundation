export interface Choices {
  readonly revision: number
  readonly picked: { readonly [target: string]: string }
  readonly order: { readonly [target: string]: readonly string[] }
}

/** Read only own entries: targets may also be JavaScript prototype names. */
export const chosen = (choices: Choices, target: string): string | undefined =>
  Object.entries(choices.picked).find(([name]) => name === target)?.at(1)

const without = <Value>(record: { readonly [key: string]: Value }, key: string) =>
  Object.entries(record).filter(([name]) => name !== key)

const withEntry = <Value>(record: { readonly [key: string]: Value }, key: string, value: Value) =>
  Object.fromEntries([...without(record, key), [key, value] as const])

export const picking = (target: string, contribution: string | undefined) => (choices: Choices): Choices => ({
  ...choices,
  picked: contribution === undefined
    ? Object.fromEntries(without(choices.picked, target))
    : withEntry(choices.picked, target, contribution),
})

export const ordering = (target: string, contributions: readonly string[]) => (choices: Choices): Choices => ({
  ...choices,
  order: withEntry(choices.order, target, [...contributions]),
})
