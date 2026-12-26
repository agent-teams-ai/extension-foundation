import assert from "node:assert/strict";
import test from "node:test";
import { workspaceBlock } from "./build-plugins.ts";

test("a workspace block is found with LF and with CRLF line ends", () => {
  const yaml = "packages:\n  - a\ncatalog:\n  react: 1.0.0\n\n  typebox: 2.0.0\nlast: true\n";
  const block = "catalog:\n  react: 1.0.0\n\n  typebox: 2.0.0\n";
  assert.equal(workspaceBlock(yaml, "catalog"), block);
  assert.equal(workspaceBlock(yaml.replaceAll("\n", "\r\n"), "catalog"), block);
});
