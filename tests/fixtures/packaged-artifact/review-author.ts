import type { ReviewPlugin } from "./review-contract.js";

/** Independent author: type-only contract, no Host or private implementation import. */
export const review: ReviewPlugin["review"] = (title, settings, format) => {
  if (title.length <= settings.limit) return null;
  const finding = `Title length ${title.length} exceeds ${settings.limit}`;
  return format === undefined ? finding : format(finding);
};

export const publishFinding: ReviewPlugin["publishFinding"] = (finding, receive) => receive(finding);
