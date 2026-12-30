import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openApplication, type TestApplicationBorrow } from "../src/application.ts";
import { testAssetOwner } from "./asset-owner.ts";

test("TEST resource reservation holds actual Notes read until settlement", async () => {
  const data = await mkdtemp(join(tmpdir(), "ef-notes-asset-owner-"));
  const received = Promise.withResolvers<TestApplicationBorrow>();
  const app = await openApplication(data, { borrow: received.resolve });
  try {
    const borrowed = await received.promise;
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const owner = testAssetOwner({
      files: { read: (file, signal) => {
        const actual = borrowed.files.read(file, signal);
        entered.resolve();
        return actual.then(async value => { await release.promise; return value; }, async error => { await release.promise; throw error; });
      } },
      maxReads: 1, maxBytes: 10, writerFrameBytes: 1,
    });
    const attachment = owner.forAttachment(() => () => {}); // No retirement has been proved.
    const lease = attachment.acquire(0, 1);
    assert.ok(lease);
    assert.equal(attachment.acquire(0, 1), undefined);
    const file = { packageDigest: "sha256:" + "0".repeat(64), path: "views/absent.js",
      fileDigest: "sha256:" + "0".repeat(64), size: 0 };
    const pending = lease.read(file, new AbortController().signal);
    const refused = assert.rejects(pending, { code: "resource-unavailable" });
    await entered.promise;
    const closing = lease.close();
    assert.deepEqual(owner.usage(), { active: 1, bytes: 5 });
    release.resolve();
    await refused;
    await closing;
    assert.deepEqual(owner.usage(), { active: 0, bytes: 0 });
    await assert.rejects(lease.read(file, new AbortController().signal));
    await app.close();
    await assert.rejects(borrowed.files.read(file, new AbortController().signal), { code: "resource-unavailable" });
  } finally {
    await app.close();
    await rm(data, { recursive: true, force: true });
  }
});
