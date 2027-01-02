/** The slot owner consumes this sequence in the same CAS as acceptance, including rejected attempts. */
export const nextGenerationId = (slot: { readonly domainId: string; readonly generationSequence: number }): string | undefined =>
  Number.isSafeInteger(slot.generationSequence) && slot.generationSequence >= 0 && slot.generationSequence < Number.MAX_SAFE_INTEGER
    ? `${slot.domainId}/generation/${slot.generationSequence + 1}` : undefined
