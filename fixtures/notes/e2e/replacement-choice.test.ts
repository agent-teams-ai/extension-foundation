import assert from "node:assert/strict";
import test from "node:test";
import type { InstallPreview } from "@extension-foundation/host";
import type { PluginClient } from "@extension-foundation/host/client";
import { reviewedReplacements, submitReplacement } from "../desktop/replacement-choice.ts";

test("reviewed replacement uses the exact target and contribution, and can restore the default", async () => {
  const preview = { manifest: { contributes: [
    { id: "carol/rules/local", target: "acme/projects/create-task", action: "replace" },
    { id: "carol/rules/label", target: "bob/history/tab", action: "change" },
  ] } } as unknown as InstallPreview;
  const offers = reviewedReplacements(preview);
  assert.deepEqual(offers, [{ target: "acme/projects/create-task", contribution: "carol/rules/local" }]);
  const requests: unknown[] = [];
  const client = { do: { choose: async (request: unknown) => { requests.push(request); return { conflicts: [] }; } } } as unknown as PluginClient;
  const offer = offers[0]; assert.ok(offer);
  assert.deepEqual(await submitReplacement(client, offer, true), { conflicts: [] });
  await submitReplacement(client, offer, false);
  assert.deepEqual(requests, [
    { target: "acme/projects/create-task", contribution: "carol/rules/local" },
    { target: "acme/projects/create-task" },
  ]);
  const denied = { do: { choose: async () => { throw new Error("not allowed"); } } } as unknown as PluginClient;
  await assert.rejects(submitReplacement(denied, offer, true), /not allowed/);
});
