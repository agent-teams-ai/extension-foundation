import assert from "node:assert/strict";

/** A deterministic test barrier observes retained calls; it owns no generation or resource. */
export function invocationBarriers() {
  const waiting = new Map<string, {
    readonly entered: PromiseWithResolvers<void>; readonly proceed: PromiseWithResolvers<void>; claimed: boolean;
  }>();
  return {
    arm: (generationId: string) => {
      assert.ok(!waiting.has(generationId));
      const gate = { entered: Promise.withResolvers<void>(), proceed: Promise.withResolvers<void>(), claimed: false };
      waiting.set(generationId, gate);
      return { entered: gate.entered.promise, release: () => gate.proceed.resolve() };
    },
    beforeInvoke: async (generationId: string) => {
      const gate = waiting.get(generationId);
      if (gate === undefined || gate.claimed) return;
      gate.claimed = true;
      gate.entered.resolve();
      try { await gate.proceed.promise; }
      finally { waiting.delete(generationId); }
    },
    releaseAll: () => { for (const gate of waiting.values()) gate.proceed.resolve(); },
  };
}
