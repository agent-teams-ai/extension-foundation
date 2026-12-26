const SECOND = 1_000
const DELAYS = [1, 5, 30, 120, 600, 1_800, 7_200].map((seconds) => seconds * SECOND)

/** How long after failure number `tries` the next try comes; `undefined`: there is none. */
export const retryDelay = (tries: number): number | undefined => DELAYS.at(tries - 1)

/** The longest wait, used to save a record again for as long as the storage fails. */
export const LONGEST_DELAY = DELAYS.at(-1) ?? SECOND
