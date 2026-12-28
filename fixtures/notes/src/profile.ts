/** The private desktop process chooses a fixed account before opening any page.
 * Renderer messages never supply it. This fixture has one owner and another
 * account with no owner rights; it does not implement a login service.
 */
export function connectionAccount(profile: string | undefined): { readonly kind: "person"; readonly id: string } {
  if (profile !== undefined && profile !== "local" && profile !== "other") throw new Error("notes-profile-invalid");
  return Object.freeze({ kind: "person", id: profile ?? "local" });
}
