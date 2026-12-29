import type { DrawnFieldPresentation, EditRender } from "../../../src/features/ui/index.ts"

declare const result: EditRender
const presentation: DrawnFieldPresentation = { editTransition: result.transition }
const ordinary: DrawnFieldPresentation = {}
// @ts-expect-error only accepted authority transitions can be presented
const invalid: DrawnFieldPresentation = { editTransition: "pending" }
// @ts-expect-error this presentation carries no receipt or authority
const receipt: DrawnFieldPresentation = { receipt: {} }
void [presentation, ordinary, invalid, receipt]
