export const MAXIMUM_HEADER_BYTES = 16_384

export interface SecretSlot { readonly header: string; readonly name: string; readonly prefix: string }
export interface PluginHeaders {
  readonly plain: Readonly<Record<string, string>>
  readonly secrets: readonly SecretSlot[]
}
type Given = string | { readonly secret: { readonly name: string }; readonly prefix?: string }

const refused: ReadonlySet<string> = new Set([
  "host", "connection", "content-length", "transfer-encoding", "upgrade", "te", "trailer", "expect", "cookie",
])
const token = /^[!#$%&'*+.^_`|~0-9a-z-]+$/u

/** Printable bytes and tabs: nothing that ends a line, and nothing Node would reject with the value in its error. */
export const validValue = (value: string): boolean => /^[\t\x20-\x7e\x80-\xff]*$/u.test(value)

const allowedName = (name: string): boolean =>
  token.test(name) && !refused.has(name) && !name.startsWith("proxy-") && !name.startsWith("sec-")

/** The headers of the plugin under lower-case names. `undefined`: one of them may not be sent. */
export const pluginHeaders = (given: Readonly<Record<string, Given>>): PluginHeaders | undefined => {
  const plain = new Map<string, string>()
  const secrets: SecretSlot[] = []
  const names = new Set<string>()
  for (const [written, value] of Object.entries(given)) {
    const name = written.toLowerCase()
    if (!allowedName(name) || names.has(name) || (typeof value === "string" && !validValue(value))) {
      return undefined
    }
    names.add(name)
    if (typeof value === "string") {
      plain.set(name, value)
    } else {
      secrets.push({ header: name, name: value.secret.name, prefix: value.prefix ?? "" })
    }
  }
  return { plain: Object.fromEntries(plain), secrets }
}

/** What goes to an origin other than the first one. */
export const carriedOn = (headers: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(headers).filter(([name]) => name === "accept" || name === "content-type"))

export const headerBytes = (headers: Readonly<Record<string, string>>): number =>
  Object.entries(headers).reduce((sum, [name, value]) => sum + name.length + value.length + 4, 0)

export const answerHeaders = (headers: Readonly<Record<string, readonly string[]>>): Record<string, string> =>
  Object.fromEntries(Object.entries(headers)
    .filter(([name]) => name !== "set-cookie" && name !== "set-cookie2")
    .map(([name, values]) => [name, values.join(", ")]))
