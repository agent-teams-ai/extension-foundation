import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { createFileSource } from "../adapters/file-source.ts"
import { createNpmSource } from "../adapters/npm-source.ts"
import { sha256 } from "../adapters/sha256.ts"
import { unpackTar } from "../adapters/unpack-tar.ts"
import { sourceRegistry } from "../application/use-cases/source-registry.ts"
import { sourceVersions } from "../application/use-cases/source-versions.ts"
import { openPackage } from "../application/use-cases/open-package.ts"
import type { Packages } from "../contracts/packages.ts"
import { failures } from "./failures.ts"
import type { PackagesPorts } from "./packages.contracts.ts"
import { packagesDeclaration } from "./packages.declaration.ts"

export const packagesModule = implement<PackagesPorts>()(packagesDeclaration, ({ sources }) =>
  Effect.sync(() => {
    const opening = {
      sources: sourceRegistry([createFileSource(), createNpmSource(), ...sources]),
      unpack: unpackTar,
      sha256,
      failures,
    }
    const packages: Packages = Object.freeze({
      versions: sourceVersions(opening.sources, failures),
      open: (source, signal) => openPackage(opening, source, signal),
    } satisfies Packages)
    return { instance: packages, capabilities: { "extension-foundation/host/packages": packages } }
  }),
)
