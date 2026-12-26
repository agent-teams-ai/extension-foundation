// Run by the tests of the author kit: opens the package of a file as the Host does and prints what it read.
import { pathToFileURL } from "node:url"
import { withPackages } from "../features/packages/support.ts"

const [file = ""] = process.argv.slice(2)
const { digest, manifest, files } = await withPackages((packages) =>
  packages.open(pathToFileURL(file).href, new AbortController().signal))
process.stdout.write(JSON.stringify({ digest, manifest, files: [...files.keys()].toSorted() }))
