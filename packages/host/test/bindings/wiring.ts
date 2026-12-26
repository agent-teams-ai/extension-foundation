import { checkWiring, type WiringOracle } from "@get-modular/conformance"
import type { SuccessfulComposition } from "@get-modular/assembly"
import type { ModuleDeclaration } from "@get-modular/core"

export interface Binding {
  readonly module: string
  readonly slot: string
  readonly provider: string
}

/** Check the hand-written binding promises and provider pins without overwriting equal-capability rows. */
export function checkBindings(
  composition: SuccessfulComposition,
  declarations: readonly ModuleDeclaration[],
  expected: { readonly bindings: readonly Binding[]; readonly roots: readonly string[]; readonly unused?: Readonly<Record<string, string>> },
): void {
  const oracles: WiringOracle[] = [{ providers: { ...expected.unused }, roots: expected.roots }]
  for (const row of expected.bindings) {
    const consumer = declarations.find((entry) => entry.implementationId === row.module)
    const slot = consumer?.slots.find((entry) => entry.slotId === row.slot)
    if (slot === undefined) {
      throw new Error(`no slot "${row.slot}" of ${row.module}`)
    }
    oracles.push({
      providers: { [slot.capabilityId]: row.provider },
      rows: [{ consumer: row.module, slot: row.slot, providers: [row.provider] }],
    })
  }
  checkWiring(composition, oracles, { declarations })
}
