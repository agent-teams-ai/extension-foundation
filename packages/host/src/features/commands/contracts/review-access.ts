/** Trusted Host admission from the local root or one authenticated connection, never a page payload. */
export interface ReviewAccess {
  readonly connection: string | undefined
  readonly current: () => boolean
}
