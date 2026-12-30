import assert from "node:assert/strict";
import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Subject } from "@extension-foundation/host";
import { openApplication, type TestApplicationBorrow } from "../src/application.ts";
import { testAssetOwner } from "./asset-owner.ts";
import { openI8bTransport, type I8bLimits } from "./desktop-i8b-server.ts";
import type { trustedDeskArchiveView } from "./desktop-w1-fixture.ts";

/** Run from the copied installed application, never the workspace's Host. */
export async function openI8bNotes(input: {
  readonly installedApp: string;
  readonly data: string;
  readonly fixture: ReturnType<typeof trustedDeskArchiveView>;
  readonly script: Uint8Array;
  readonly scriptSha256: string;
  readonly actors: readonly Subject[];
  readonly transport: I8bLimits;
  readonly assetBudget: { readonly maxBytes: number; readonly maxReads: number; readonly writerFrameBytes: number };
}) {
  const appRoot = await realpath(input.installedApp);
  if (await realpath(fileURLToPath(import.meta.url)) !== join(appRoot, "e2e", "desktop-i8b-notes.ts")) {
    throw new Error("i8b-test-installed-app-required");
  }
  for (const name of ["NOTES_APP", "NOTES_KILL", "NOTES_FAULT", "NOTES_ALLOW"]) {
    if (process.env[name] !== undefined) throw new Error("i8b-test-ordinary-policy-required");
  }
  if (process.env["EF_NOTES_PROFILE"] !== undefined && process.env["EF_NOTES_PROFILE"] !== "local") {
    throw new Error("i8b-test-owner-profile-required");
  }
  if (input.assetBudget.writerFrameBytes < input.transport.maxOutgoingBytes) throw new Error("i8b-test-writer-allowance-required");
  const captured: { value?: TestApplicationBorrow } = {};
  const application = await openApplication(input.data, { borrow: value => { captured.value = value; } });
  try {
    const borrow = captured.value;
    if (borrow === undefined || borrow.area !== application.area) throw new Error("i8b-test-host-borrow-required");
    const person = { kind: "person", id: "local" } as const;
    const preview = await borrow.area.preview("file:" + input.fixture.archive, person);
    assert.equal(preview.digest, input.fixture.packageDigest);
    assert.equal(preview.manifest.id, "hana/desk");
    const items = preview.manifest.contributes.filter(item => item.id === input.fixture.contribution && item.target === input.fixture.target);
    assert.equal(items.length, 1);
    assert.equal(items[0]?.views?.[input.fixture.view]?.web, input.fixture.webPath);
    const files = preview.manifest.files.filter(file => file.path === input.fixture.webPath && file.purpose === "view");
    assert.equal(files.length, 1);
    assert.equal(files[0]?.digest, input.fixture.webDigest);
    assert.equal(files[0]?.size, input.fixture.webSize);
    const result = await borrow.area.install(preview.preview, person, "fresh");
    assert.equal(result.status, "selected");
    const selected = await borrow.area.operation("hana/desk", result.operation, person);
    assert.equal(selected.status, "selected");
    const running = (await borrow.area.list()).filter(plugin => plugin.plugin === "hana/desk" && plugin.status === "running");
    assert.equal(running.length, 1);
    let reads = 0;
    const owner = testAssetOwner({ ...input.assetBudget, files: { read: (file, signal) => {
      reads += 1; return borrow.files.read(file, signal);
    } } });
    // No observer reports physical retirement from WebSocket close or write completion.
    const neverRetired = (): (() => void) => () => {};
    const transport = await openI8bTransport({ area: borrow.area, actors: input.actors, script: input.script,
      scriptSha256: input.scriptSha256, limits: input.transport, assets: () => owner.forAttachment(neverRetired) });
    let finished: Promise<void> | undefined;
    return { origin: transport.origin, cookieName: transport.cookieName, sessions: transport.sessions,
      connections: transport.connections, reads: () => reads, usage: owner.usage,
      close: (): Promise<void> => {
        finished ??= (async () => {
          await transport.close();
          const usage = owner.usage();
          if (usage.active !== 0 || usage.bytes !== 0) throw new Error("i8b-test-asset-custody-pending");
          const report = await application.close();
          if (report === null || typeof report !== "object" || !("complete" in report) || report.complete !== true
            || !("settled" in report) || report.settled !== true) throw new Error("i8b-test-application-cleanup-pending");
        })();
        return finished;
      } };
  } catch (error) {
    try {
      const report = await application.close();
      if (report === null || typeof report !== "object" || !("settled" in report) || report.settled !== true) {
        throw new Error("i8b-test-application-cleanup-pending");
      }
    } catch (cleanup) { throw new AggregateError([error, cleanup], "i8b-test-start-cleanup-failed"); }
    throw error;
  }
}
