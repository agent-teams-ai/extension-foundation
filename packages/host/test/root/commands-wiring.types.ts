import type { EffectDependenciesOf } from "@get-modular/effect"
import type { CommandsPorts } from "../../src/features/commands/composition/commands.contracts.ts"
import type { commandsModule } from "../../src/features/commands/composition/commands.module.ts"

type Dependencies = EffectDependenciesOf<typeof commandsModule>

// Pin the previous slot-to-capability associations independently of the declaration.
interface PreviousDependencies {
  readonly "version-changes": CommandsPorts["extension-foundation/host/version-changes"]["value"]
  readonly "newer-versions": CommandsPorts["extension-foundation/host/newer-versions"]["value"]
  readonly session: CommandsPorts["extension-foundation/host/installation-session"]["value"]
  readonly custody: CommandsPorts["extension-foundation/host/installation-custody"]["value"]
  readonly archive: CommandsPorts["extension-foundation/host/archive"]["value"]
  readonly "state-sets": CommandsPorts["extension-foundation/host/state-sets"]["value"]
  readonly "place-choices": CommandsPorts["extension-foundation/host/place-choices"]["value"]
  readonly installations: CommandsPorts["extension-foundation/host/installations"]["value"]
  readonly "plugin-states": CommandsPorts["extension-foundation/host/plugin-states"]["value"]
  readonly running: CommandsPorts["extension-foundation/host/running"]["value"]
  readonly actions: CommandsPorts["extension-foundation/host/actions"]["value"]
  readonly calls: CommandsPorts["extension-foundation/host/calls"]["value"]
  readonly "relation-graph": CommandsPorts["extension-foundation/host/relation-graph"]["value"]
  readonly packages: CommandsPorts["extension-foundation/host/packages"]["value"]
  readonly diagnostics: CommandsPorts["extension-foundation/host/diagnostics"]["value"]
  readonly files: CommandsPorts["extension-foundation/host/files"]["value"]
  readonly capabilities: CommandsPorts["extension-foundation/host/capabilities"]["value"]
  readonly access: CommandsPorts["extension-foundation/host/access"]["value"]
  readonly "guarded-states": CommandsPorts["extension-foundation/host/guarded-states"]["value"]
  readonly settings: CommandsPorts["extension-foundation/host/settings"]["value"]
  readonly grants: CommandsPorts["extension-foundation/host/grants"]["value"]
  readonly questions: CommandsPorts["extension-foundation/host/questions"]["value"]
  readonly history: CommandsPorts["extension-foundation/host/history"]["value"]
  readonly rights: CommandsPorts["extension-foundation/host/rights"]["value"]
  readonly names: CommandsPorts["extension-foundation/host/names"]["value"]
  readonly "permission-summary": CommandsPorts["extension-foundation/host/permission-summary"]["value"]
}

type Assert<T extends true> = T
type Assignable<From, To> = [From] extends [To] ? true : false
type SharedSlots = keyof PreviousDependencies & keyof Dependencies
// A widened slot would make assignability succeed in both directions.
type IsAny<Value> = 0 extends 1 & Value ? true : false
type SlotTypeIntegrity = {
  [Slot in SharedSlots]: [IsAny<PreviousDependencies[Slot]>, IsAny<Dependencies[Slot]>] extends [false, false] ? true : false
}
type SlotCompatibility = {
  [Slot in SharedSlots]:
    Assignable<PreviousDependencies[Slot], Dependencies[Slot]> extends true
      ? Assignable<Dependencies[Slot], PreviousDependencies[Slot]>
      : false
}

export type WiringCompatibility = [
  Assert<Assignable<Exclude<keyof PreviousDependencies, keyof Dependencies>, never>>,
  Assert<Assignable<Exclude<keyof Dependencies, keyof PreviousDependencies>, never>>,
  Assert<Assignable<PreviousDependencies, Dependencies>>,
  Assert<Assignable<Dependencies, PreviousDependencies>>,
  Assert<SlotCompatibility[SharedSlots]>,
  Assert<SlotTypeIntegrity[SharedSlots]>,
]

declare const dependencies: Dependencies
declare const withoutRights: Omit<PreviousDependencies, "rights">

// @ts-expect-error Commands needs the rights port.
const missing: Dependencies = withoutRights
// @ts-expect-error A string does not implement the rights port.
const wrong: Dependencies = { ...dependencies, rights: "owner" }
// @ts-expect-error An undeclared slot cannot be passed to Commands.
const extra: Dependencies = { ...dependencies, unexpected: true }

void [missing, wrong, extra]
