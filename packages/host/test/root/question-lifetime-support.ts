import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { grantsGroup } from "../../src/features/grants/composition/grants.group.ts"
import { questionsGroup } from "../../src/features/questions/composition/questions.group.ts"
import { GrantsContract, InstallationSessionContract, QuestionsContract } from "../../src/features/questions/composition/questions.contracts.ts"
import type { QuestionsPorts } from "../../src/features/questions/composition/questions.contracts.ts"
import type { Grants } from "../../src/features/grants/contracts/grants.ts"
import type { Questions } from "../../src/features/questions/contracts/questions.ts"
import type { PluginStorage } from "../../src/features/installations/contracts/storage.ts"
import type { History } from "../../src/features/history/contracts/history.ts"
import type { Rights } from "../../src/features/rights/contracts/rights.ts"
interface Inputs { readonly storage: PluginStorage; readonly history: History; readonly rights: Rights }
import { historyDeclaration, rightsDeclaration, storageDeclaration } from "../features/questions/support.ts"
const owner = { authority: "extension-foundation", path: ["host"] }
const rootDeclaration = declareModule({ moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default", owner,
  provides: [], slots: [QuestionsContract.slot("questions", required()), GrantsContract.slot("grants", required())],
})
const sessionDeclaration = declareModule({ moduleId: "extension-foundation/host/test-session", implementationId: "extension-foundation/host/test-session/default", owner,
  provides: [InstallationSessionContract.provide()], slots: [],
})
class Roots extends Context.Service<Roots, { readonly feature: { readonly questions: Questions; readonly grants: Grants } }>()("test/question-grant-lifetime") {}
/** Cross-feature integration owns one graph of both real modules; feature tests retain isolated ports. */
export const withActualQuestions = async <A, E>(neighbours: Inputs, program: (ports: { readonly questions: Questions; readonly grants: Grants }) => Effect.Effect<A, E>): Promise<A> => {
  const storage = implement<QuestionsPorts>()(storageDeclaration, () => Effect.succeed({ instance: neighbours.storage,
    capabilities: { "extension-foundation/host/storage": neighbours.storage } }))
  const rights = implement<QuestionsPorts>()(rightsDeclaration, () => Effect.succeed({ instance: neighbours.rights,
    capabilities: { "extension-foundation/host/rights": neighbours.rights } }))
  const history = implement<QuestionsPorts>()(historyDeclaration, () => Effect.succeed({ instance: neighbours.history,
    capabilities: { "extension-foundation/host/history": neighbours.history } }))
  const session = implement<QuestionsPorts>()(sessionDeclaration, () => Effect.succeed({ instance: undefined,
    capabilities: { "extension-foundation/host/installation-session": { exclusiveOwner: Effect.succeed("test-profile") } } }))
  const root = implement<QuestionsPorts>()(rootDeclaration, ports => Effect.succeed({ instance: ports, capabilities: {} }))
  const prepared = await effectFor<QuestionsPorts>().prepare({ profileId: "extension-foundation/host/question-grant-lifetime/test",
    modules: [session, storage, rights, history, group("extension-foundation/host/test", [grantsGroup, questionsGroup, root])], roots: { feature: root } })
  if (prepared.status !== "prepared") throw new Error(JSON.stringify(prepared))
  return Effect.runPromise(Effect.flatMap(Roots, ({ feature }) => program(feature)).pipe(Effect.provide(prepared.prepared.layer(Roots))))
}
