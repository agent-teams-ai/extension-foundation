/** One cold-start pass, then retry only after a hold release or an explicit ownership change. */
export const makeCollectionState = () => {
  const dirty = new Map<string, symbol | undefined>()
  return {
    collection: (area: string) => {
      if (!dirty.has(area)) {dirty.set(area, Symbol())}
      return dirty.get(area)
    },
    collected: (area: string, token: symbol | undefined) => {
      if (dirty.get(area) === token) {dirty.set(area, undefined)}
    },
    released: (area: string) => { dirty.set(area, Symbol()) },
  }
}
