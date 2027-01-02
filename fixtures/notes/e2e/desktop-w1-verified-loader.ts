import type { KitMount } from "@extension-foundation/host/dom"

/** TEST-only loader: import only bytes matching the trusted installed Kit archive. */
export async function verifiedKitMount(bytes: Uint8Array, config: { readonly webSize: number; readonly webDigest: string }): Promise<KitMount> {
  if (bytes.length !== config.webSize) throw new Error("fixture-web-size-mismatch")
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes)))
  const hex = Array.from(digest, value => value.toString(16).padStart(2, "0")).join("")
  if (`sha256:${hex}` !== config.webDigest) throw new Error("fixture-web-digest-mismatch")
  const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: "text/javascript" }))
  try {
    const module: unknown = await import(url)
    if (typeof module !== "object" || module === null || !("mount" in module) || typeof module.mount !== "function") throw new Error("fixture-mount-missing")
    return module.mount as KitMount
  } finally { URL.revokeObjectURL(url) }
}
