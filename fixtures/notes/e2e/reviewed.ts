import assert from "node:assert/strict";
import { conversation, request, result, type Reply, type Request } from "./process.ts";

type Application = ReturnType<typeof conversation>;
export type ReviewedStep = Request | ((app: Application) => Promise<Reply>);

/** Two real CLI requests in the same authenticated process; no source-install compatibility route. */
export const reviewedInstall = (source: string): ReviewedStep => async app => {
  const shown = await app.send(request("preview", { source }));
  if (!shown.ok) return shown;
  const preview = result<{ preview: string; operation: string; choices: readonly string[] }>(shown);
  assert.equal(typeof preview.preview, "string");
  assert.equal(typeof preview.operation, "string");
  assert.ok(preview.choices.includes("fresh"));
  const installed = await app.send(request("install", { preview: preview.preview, choice: "fresh" }));
  if (installed.ok) assert.equal(result<{ operation: string }>(installed).operation, preview.operation);
  return installed;
};
export const sendReviewed = (app: Application, step: ReviewedStep): Promise<Reply> =>
  typeof step === "function" ? step(app) : app.send(step);

/** Explicit review and submit, preserving the original operation and offered retention choice. */
export const reviewedRemoval = (plugin: string, choice: "keep" | "delete" = "keep"): ReviewedStep => async app => {
  const shown = await app.send(request("previewRemoval", { plugin }));
  if (!shown.ok) return shown;
  const preview = result<{ preview: string; operation: string; choices: readonly string[] }>(shown);
  assert.ok(preview.choices.includes(choice));
  const removed = await app.send(request("remove", { preview: preview.preview, choice }));
  if (removed.ok) assert.equal(result<{ operation: string }>(removed).operation, preview.operation);
  return removed;
};

export async function reviewedSession(data: string, ...steps: readonly ReviewedStep[]): Promise<readonly Reply[]> {
  const app = conversation(data), replies: Reply[] = [];
  try {
    for (const step of steps) replies.push(await sendReviewed(app, step));
  } finally { await app.end(); }
  return replies;
}
