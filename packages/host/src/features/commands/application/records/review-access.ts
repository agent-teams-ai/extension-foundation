class CapturedReviewAccess {
  readonly #retained: () => boolean
  readonly connection: string | undefined
  readonly current: () => boolean

  constructor(connection: string | undefined, current: () => boolean) {
    this.#retained = current
    this.connection = connection
    this.current = () => this.#retained()
    Object.freeze(this)
  }
}

/** Capture the original synchronous predicate before any authorization or storage await. */
export function captureReviewAccess(connection: string | undefined, current: () => boolean) {
  return new CapturedReviewAccess(connection, current)
}
export type ReviewAccess = ReturnType<typeof captureReviewAccess>
