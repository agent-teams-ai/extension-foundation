import type { Installation } from "../application/ports/instance.ts"

/** A generation carries its original installation and data-set authority through every state access. */
export function generationPorts(value: Installation) {
  const installation = Object.freeze({ installationId: value.installationId, generationId: value.generationId, data: value.data })
  return <Ref extends object>(ref: Ref) => ({ ...ref, installation })
}
