import { Effect } from "effect"
import type { Admission, AdmissionFacts } from "../ports/admission.ts"
import type { Failures } from "../ports/failures.ts"
import type { PendingSwitch, PluginKey } from "../ports/installation.ts"

/** No extension code or effectful mutation belongs in this bounded rights check. */
export const boundedAdmission = <E, R>(failures: Failures, admit: Admission<E, R>): Admission<E | ReturnType<Failures["admission"]>, R> =>
  facts => Effect.suspend(() => admit(facts)).pipe(Effect.interruptible, Effect.timeoutOrElse({
    duration: "5 seconds", orElse: () => Effect.fail(failures.admission(facts.key.plugin)),
  }))

export const admissionFacts = (key: PluginKey, pending: PendingSwitch): AdmissionFacts => Object.freeze({
  key: Object.freeze({ ...key }), installationId: pending.installationId,
  binding: Object.freeze({ ...pending.binding, by: Object.freeze({ ...pending.binding.by }) }),
  request: Object.freeze({ ...pending.request,
    ...(pending.request.expectedHead === undefined ? {} : { expectedHead: Object.freeze({ ...pending.request.expectedHead }) }),
    candidate: Object.freeze({ ...pending.request.candidate, contract: Object.freeze({ ...pending.request.candidate.contract }) }),
  }),
})
