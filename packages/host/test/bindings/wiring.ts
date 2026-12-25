import { checkWiring } from "@get-modular/conformance"
import type { SuccessfulComposition } from "@get-modular/assembly"
import type { ModuleDeclaration } from "@get-modular/core"

export interface Binding {
  readonly module: string
  readonly slot: string
  readonly provider: string
}

/** Every slot of `declarations` is listed in `bindings` by hand, and the composition binds it so. */
export function checkBindings(
  composition: SuccessfulComposition,
  declarations: readonly ModuleDeclaration[],
  expected: { readonly bindings: readonly Binding[]; readonly roots: readonly string[]; readonly unused?: Readonly<Record<string, string>> },
): void {
  const providers: Record<string, string> = { ...expected.unused }
  for (const row of expected.bindings) {
    const consumer = declarations.find((entry) => entry.implementationId === row.module)
    const slot = consumer?.slots.find((entry) => entry.slotId === row.slot)
    if (slot === undefined) {
      throw new Error(`no slot "${row.slot}" of ${row.module}`)
    }
    providers[slot.capabilityId] = row.provider
  }
  checkWiring(composition, [{ providers, roots: expected.roots }], { declarations })
}
