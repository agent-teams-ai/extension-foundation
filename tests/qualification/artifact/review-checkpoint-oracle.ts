/** Exact known TEST authority history, independent of the runtime's serializer or output. */
export function expectedReviewCheckpoint(replacementDigest: string) {
  const previousHead = { generationId: "review-A", revision: "review-head/0" };
  const head = { generationId: "review-B", revision: "review-head/1" };
  const current = { generationId: "review-B", closureId: `${replacementDigest}/review-limit/5`,
    contract: { id: "fixture/review-invocation", revision: "1" }, profile: "cooperative-operation-v1" };
  return { schemaVersion: 1, domainId: "fixture/document-review", enabled: false, head, current,
    receipts: [{ status: "committed", request: { domainId: "fixture/document-review", attemptId: "review-A-to-B",
      basis: "review-enabled/1", expectedHead: previousHead, candidate: current }, previousHead, head }] };
}
