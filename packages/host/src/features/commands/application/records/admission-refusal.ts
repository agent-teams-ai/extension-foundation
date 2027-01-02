/** Only a definitive pre-CAS admission denial may become this attempt's technical rejection. */
export const admissionRefusal = (failure: unknown): string | undefined => {
  if (typeof failure !== "object" || failure === null) {return undefined}
  if ("_tag" in failure) {
    const { _tag: tag } = failure
    if (tag === "AdmissionDenied") {return "authorization-unavailable"}
  }
  if (!("code" in failure)) {return undefined}
  switch (failure.code) {
    case "not-allowed": case "revision-changed": case "stale-review": return failure.code
    case "host-closed": return "cancelled"
    default: return undefined
  }
}
