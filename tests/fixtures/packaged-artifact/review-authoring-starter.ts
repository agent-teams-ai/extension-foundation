import type { QuotaPlugin, ReviewPlugin } from "./review-contract.js";
import { findingFor } from "./review-authoring-finding.js";

/** Ordinary local-helper example; no Host SDK or TEST witness. */
export const review: ReviewPlugin["review"] = (title, settings, format) => {
  const finding = findingFor(title, settings.limit);
  return finding === null || format === undefined ? finding : format(finding);
};
export const publishFinding: ReviewPlugin["publishFinding"] = (finding, receive) => receive(finding);
export const admitQueue: QuotaPlugin["admitQueue"] = (queue, occupied, settings) => ({
  allowed: settings.queues.includes(queue) && occupied < settings.capacity,
  free: settings.capacity - occupied,
});
