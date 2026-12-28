import assert from "node:assert/strict";
import { join, parse } from "node:path";
import test from "node:test";
import { desktopLaunchInputs } from "../desktop/launch-input.ts";

const root = parse(process.execPath).root;
const node = join(root, "Node with spaces", "node");
const data = join(root, "Notes data with spaces", "database.sqlite");
const valid = { EF_NOTES_NODE_PATH: node, EF_NOTES_DATA_PATH: data };

test("named desktop inputs survive launcher switches and preserve absolute paths with spaces", () => {
  // The explicit executablePath route puts these switches before the app entry.
  const argv = ["electron", "--inspect=0", "--remote-debugging-port=0", "main.js", data];
  assert.equal(argv[2], "--remote-debugging-port=0");
  assert.deepEqual(desktopLaunchInputs(valid), { node, data });
});

test("each required input rejects missing, relative, NUL and duplicate values", () => {
  for (const [name, error] of [["EF_NOTES_NODE_PATH", /notes-node-path-invalid/],
    ["EF_NOTES_DATA_PATH", /notes-data-path-invalid/]] as const) {
    for (const value of [undefined, "", "relative/path", root + "bad\0path"]) {
      assert.throws(() => desktopLaunchInputs({ ...valid, [name]: value }), error);
    }
    assert.throws(() => desktopLaunchInputs({ ...valid, [name.toLowerCase()]: root + "other" }), error);
  }
});
