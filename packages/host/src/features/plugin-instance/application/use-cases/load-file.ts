import type * as Port from "../ports/instance.ts"

interface Sources {
  readonly installation: Port.Installation
  readonly files: Port.Files
}

export type Handler = (...args: unknown[]) => unknown
const isHandler = (value: unknown): value is Handler => typeof value === "function"

/** A file is loaded on its first call and remembered; a failed load is not. */
export function fileLoader({ installation, files }: Sources) {
  const loaded = new Map<string, Promise<Handler>>()
  const read = async (path: string): Promise<Handler> => {
    const module = await files.load(installation.digest, path)
    const run = typeof module === "object" && module !== null && "run" in module ? module.run : undefined
    if (!isHandler(run)) {
      throw new TypeError("the file exports no run function")
    }
    return run
  }
  return (path: string): Promise<Handler> => {
    const known = loaded.get(path) ?? read(path)
    loaded.set(path, known)
    known.catch(() => loaded.delete(path))
    return known
  }
}
