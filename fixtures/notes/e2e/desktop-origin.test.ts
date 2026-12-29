import assert from "node:assert/strict";
import { test } from "node:test";
import { notesDocument, notesRenderer, notesResource, sameNotesDocument } from "../desktop/app-origin.ts";

test("Notes origin serves only its exact built application resources", () => {
  assert.equal(notesResource("GET", notesDocument), "index.html");
  assert.equal(notesResource("GET", notesRenderer), "renderer.js");
  for (const url of ["notes://app/", "notes://app/index.html?", "notes://app/index.html#",
    "notes://other/index.html", "notes://app/%69ndex.html", "notes://app/../index.html",
    "notes://app/preload.cjs", "file:///index.html", "https://app/index.html"]) {
    assert.equal(notesResource("GET", url), undefined, url);
    assert.equal(sameNotesDocument(url), false, url);
  }
  assert.equal(notesResource("POST", notesDocument), undefined);
  assert.equal(sameNotesDocument(notesDocument), true);
});
