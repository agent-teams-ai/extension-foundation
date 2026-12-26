import { packageLimits as structuralLimits } from "@extension-foundation/core"

export const packageLimits = Object.freeze({
  ...structuralLimits,
  downloadSeconds: 60,
})
