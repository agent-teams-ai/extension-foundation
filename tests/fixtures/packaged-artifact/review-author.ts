import type { QuotaPlugin, ReviewPlugin } from "./review-contract.js";

// TEST instrumentation observes actual evaluation of these independently packed bytes.
const witness = (globalThis as { efReviewWitness?: { evaluations: number; effects: number } }).efReviewWitness;
if (witness !== undefined) witness.evaluations++;

/** Independent author: type-only contract, no Host or private implementation import. */
export const review: ReviewPlugin["review"] = (title, settings, format) => {
  if (title.length <= settings.limit) return null;
  const finding = `Title length ${title.length} exceeds ${settings.limit}`;
  return format === undefined ? finding : format(finding);
};

export const admitQueue: QuotaPlugin["admitQueue"] = (queue, occupied, settings) => ({
  allowed: settings.queues.includes(queue) && occupied < settings.capacity,
  free: settings.capacity - occupied,
});

export const publishFinding: ReviewPlugin["publishFinding"] = (finding, receive) => {
  const accepted = receive(finding);
  if (accepted && witness !== undefined) witness.effects++;
  return accepted;
};
