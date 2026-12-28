import assert from "node:assert/strict";
import { test } from "node:test";
import { sameLocalFileUrl } from "../desktop/file-url.ts";

test("only the same local renderer file is accepted across URL serializations", () => {
  const expected = "file:///C:/Users/RUNNER%7E1/app/desktop/out/index.html";
  assert.equal(sameLocalFileUrl("file:///C:/Users/RUNNER~1/app/desktop/out/index.html", expected, true), true);
  for (const actual of [
    "file:///C:/Users/RUNNER~1/app/desktop/out/other.html",
    "https://example.com/C:/Users/RUNNER~1/app/desktop/out/index.html",
    "file://remote/C:/Users/RUNNER~1/app/desktop/out/index.html",
    "file:///C:/Users/RUNNER~1/app/desktop/out/index.html?x=1",
    "file:///C:/Users/RUNNER~1/app/desktop/out/index.html#fragment",
    "file:///C:/Users/RUNNER~1/app/desktop/out/index.html?",
    "file:///C:/Users/RUNNER~1/app/desktop/out/index.html#",
    "file:///C:/Users/RUNNER~1/app/desktop/out%2Findex.html",
    "file:///C:/Users/RUNNER%ZZ1/app/desktop/out/index.html",
  ]) { assert.equal(sameLocalFileUrl(actual, expected, true), false, actual); }
  assert.equal(sameLocalFileUrl("file:///tmp/a%252Fb", "file:///tmp/a%2Fb", false), false);
  assert.equal(sameLocalFileUrl("file:///tmp/notes%20app/index.html", "file:///tmp/notes%20app/index.html", false), true);
});
