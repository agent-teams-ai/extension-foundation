/** Runtime profile facts are checked before they become owner authority. */
export const borrowedSessionOwner = (value: unknown): string | undefined => {
  if (typeof value !== "object" || value === null || !("exclusive" in value) || value.exclusive !== true || !("owner" in value) || typeof value.owner !== "string") {
    return void 0
  }
  return value.owner
}
