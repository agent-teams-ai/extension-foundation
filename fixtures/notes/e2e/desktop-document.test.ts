import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { notesDocument } from "../desktop/app-origin.ts";
import { desktopDocument, rendererUrlState } from "./desktop-document.ts";

test("trusted installation root is resolved before renderer identity checks", { skip: process.platform === "win32" }, async () => {
  const temporary = await mkdtemp(join(tmpdir(), "notes-document-"));
  try {
    const alias = join(temporary, "alias");
    await symlink(temporary, alias);
    const document = await desktopDocument(alias);
    assert.equal(document.root, await realpath(temporary));
    assert.equal(document.url, notesDocument);
  } finally { await rm(temporary, { recursive: true, force: true }); }
});

test("renderer diagnostics distinguish pending from unexpected documents", () => {
  assert.equal(rendererUrlState(notesDocument, notesDocument), "expected");
  assert.equal(rendererUrlState("about:blank", notesDocument), "pending");
  assert.equal(rendererUrlState("", notesDocument), "pending");
  assert.equal(rendererUrlState(notesDocument + "?", notesDocument), "unexpected");
  assert.equal(rendererUrlState(notesDocument, "file:///index.html"), "unexpected");
});
