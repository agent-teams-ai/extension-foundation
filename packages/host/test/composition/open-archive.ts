import { pathToFileURL } from "node:url"
import { Effect } from "effect"
import type { CheckedPackage } from "../../src/features/packages/contracts/packages.ts"
import { withPackages } from "../features/packages/support.ts"

/** The package of a file, read as the Host reads it. For the tests of the author kit. */
export const openArchive = (file: string): Promise<CheckedPackage> =>
  withPackages((packages) => packages.open(pathToFileURL(file).href, new AbortController().signal))
