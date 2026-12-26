const LONGEST = 200

/** An area id becomes part of every storage key of its area. */
export const isAreaId = (id: unknown): boolean =>
  typeof id === "string" && id.length >= 1 && id.length <= LONGEST && id.isWellFormed()
