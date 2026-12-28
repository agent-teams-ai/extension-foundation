import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { desktopDocument, rendererUrlState } from "./desktop-document.ts";

test("trusted installation root is resolved before renderer identity checks", { skip: process.platform === "win32" }, async () => {
  const temporary = await mkdtemp(join(tmpdir(), "notes-document-"));
  try {
    const alias = join(temporary, "alias");
    await symlink(temporary, alias);
    const document = await desktopDocument(alias);
    assert.equal(document.root, await realpath(temporary));
    assert.equal(document.url, pathToFileURL(join(document.root, "desktop/out/index.html")).href);
    assert.equal(rendererUrlState(pathToFileURL(join(alias, "desktop/out/index.html")).href, document.url), "unexpected");
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("renderer diagnostics distinguish pending from unexpected documents", () => {
  const expected = pathToFileURL(join(tmpdir(), "notes", "index.html")).href;
  assert.equal(rendererUrlState(expected, expected), "expected");
  assert.equal(rendererUrlState("about:blank", expected), "pending");
  assert.equal(rendererUrlState("", expected), "pending");
  assert.equal(rendererUrlState(expected + "?", expected), "unexpected");
});
