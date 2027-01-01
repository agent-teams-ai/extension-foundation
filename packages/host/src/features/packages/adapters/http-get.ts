import { PackageRefused } from "../contracts/errors.ts"
import { packageLimits } from "../domain/limits.ts"

const maximumRedirects = 3

const readBounded = async (response: Response, maximum: number): Promise<Uint8Array> => {
  const chunks: Uint8Array[] = []
  let size = 0
  // Ending the loop early cancels the rest of the response.
  for await (const chunk of response.body ?? []) {
    size += chunk.length
    if (size > maximum) {
      throw new PackageRefused({ code: "too-large" })
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export interface Request {
  /** Every address, also one of a redirect, has to have this origin. */
  readonly origin: string
  readonly signal: AbortSignal
  readonly maximum?: number
  readonly accept?: string
}

const sameOrigin = (address: URL, origin: string): URL => {
  // Another origin, or an address that carries credentials, is not the configured source.
  if (address.origin !== origin || address.username !== "" || address.password !== "") {
    throw new PackageRefused({ code: "unknown-source" })
  }
  return address
}

/** A GET that sends no credentials and follows redirects only within the origin. */
export const httpGet = async (address: URL, { origin, signal, accept, maximum = packageLimits.archiveBytes }: Request): Promise<Uint8Array> => {
  let target = sameOrigin(address, origin)
  for (let redirects = 0; redirects <= maximumRedirects; redirects += 1) {
    const response = await fetch(target, {
      redirect: "manual",
      signal,
      ...(accept === undefined ? {} : { headers: { accept } }),
    })
    const location = response.headers.get("location")
    if (response.status >= 300 && response.status < 400 && location !== null) {
      await response.body?.cancel()
      target = sameOrigin(new URL(location, target), origin)
      continue
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new PackageRefused({ code: response.status === 404 ? "not-found" : "offline" })
    }
    return await readBounded(response, maximum)
  }
  throw new PackageRefused({ code: "offline" })
}
