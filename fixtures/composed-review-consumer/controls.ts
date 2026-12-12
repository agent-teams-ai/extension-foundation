import assert from "node:assert/strict";

/** A deterministic test barrier observes retained calls; it owns no generation or resource. */
export function invocationBarriers() {
  const waiting = new Map<string, {
    readonly entered: PromiseWithResolvers<void>; readonly proceed: PromiseWithResolvers<void>; claimed: boolean;
  }[]>();
  const invoked: string[] = [];
  return {
    invoked,
    arm: (generationId: string) => {
      const gate = { entered: Promise.withResolvers<void>(), proceed: Promise.withResolvers<void>(), claimed: false };
      const gates = waiting.get(generationId) ?? [];
      assert.ok(gates.length < 4, "The selected TEST profile holds at most four calls per generation");
      gates.push(gate);
      waiting.set(generationId, gates);
      return { entered: gate.entered.promise, release: () => gate.proceed.resolve() };
    },
    beforeInvoke: async (generationId: string) => {
      invoked.push(generationId);
      const gates = waiting.get(generationId);
      const gate = gates?.find(value => !value.claimed);
      if (gate === undefined || gates === undefined) return;
      gate.claimed = true;
      gate.entered.resolve();
      try { await gate.proceed.promise; }
      finally {
        gates.splice(gates.indexOf(gate), 1);
        if (gates.length === 0) waiting.delete(generationId);
      }
    },
    releaseAll: () => { for (const gates of waiting.values()) for (const gate of gates) gate.proceed.resolve(); },
  };
}
