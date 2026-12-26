const version = /^[\^~]?(\d+)(\.\d+)?(\.\d+)?$/

/** The React range of the manifest, from the author's dev dependency: from that version up to the next major. */
export function reactRange(declared: string | undefined): string {
  const [, major, minor = ".0", patch = ".0"] = version.exec(declared ?? "") ?? []
  if (major === undefined) {
    throw new Error(`the dev dependency "react" needs a lower bound such as ^19.3.1, found ${declared ?? "none"}`)
  }
  if (Number(major) < 19) throw new Error(`a view needs React 19 or newer, the dev dependency "react" is ${declared}`)
  return `>=${major}${minor}${patch} <${Number(major) + 1}`
}
