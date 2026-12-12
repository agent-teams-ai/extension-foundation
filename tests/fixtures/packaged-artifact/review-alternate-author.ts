import type { QuotaPlugin, ReviewPlugin } from "./review-contract.js";

type TestWitness = {
  evaluations: number;
  effects: number;
};

function testWitness(): TestWitness | undefined {
  const value = (globalThis as { efReviewWitness?: unknown }).efReviewWitness;
  if (value === null || typeof value !== "object") return undefined;

  const witness = value as Partial<TestWitness>;
  return typeof witness.evaluations === "number" && typeof witness.effects === "number"
    ? witness as TestWitness
    : undefined;
}

// TEST instrumentation records actual module evaluation and accepted effects.
const evaluationWitness = testWitness();
if (evaluationWitness !== undefined) evaluationWitness.evaluations += 1;

export const review: ReviewPlugin["review"] = (title, settings, format) => {
  if (title.length <= settings.limit) return null;

  const finding = `Title length ${title.length} exceeds ${settings.limit}`;
  return format === undefined ? finding : format(finding);
};

export const publishFinding: ReviewPlugin["publishFinding"] = (finding, receive) => {
  const accepted = receive(finding);
  if (accepted === true) {
    const witness = testWitness();
    if (witness !== undefined) witness.effects += 1;
  }
  return accepted;
};

export const admitQueue: QuotaPlugin["admitQueue"] = (queue, occupied, settings) => ({
  allowed: settings.queues.includes(queue) && occupied < settings.capacity,
  free: settings.capacity - occupied,
});
