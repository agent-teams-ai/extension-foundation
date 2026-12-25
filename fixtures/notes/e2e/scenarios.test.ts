import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../src/main.ts", import.meta.url));

interface Reply {
  readonly id: number | null;
  readonly ok: boolean;
  readonly result?: unknown;
  readonly error?: { readonly code: string };
}

/** One process: every line is sent, stdin ends and the process must exit by itself. */
function session(data: string, lines: readonly string[]): readonly Reply[] {
  const run = spawnSync(process.execPath, [main, data], {
    input: lines.map(line => line + "\n").join(""), encoding: "utf8", timeout: 10_000,
  });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.split("\n").filter(line => line !== "").map(line => JSON.parse(line) as Reply);
}
const request = (id: number, cmd: string, args: object = {}): string => JSON.stringify({ id, cmd, args });

function withData(body: (data: string) => void): void {
  const data = mkdtempSync(join(tmpdir(), "ef-notes-"));
  try {
    body(data);
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

test("scenario 1: a note is still there in a new process", () => withData(data => {
  const added = { project: "p1", title: "abc", text: "body" };
  const [add] = session(data, [request(1, "note.add", added), request(2, "close")]);
  assert.equal(add?.ok, true);
  const { id } = add.result as { id: string };
  const [list] = session(data, [request(1, "note.list")]);
  assert.deepEqual(list?.result, [{ id, ...added }]);
}));

test("a refused line is answered and the process goes on", () => withData(data => {
  const replies = session(data, [
    "not json", JSON.stringify({ cmd: "note.list", args: {} }), request(1, "note.add", { project: "p1" }),
    request(2, "unknown"), request(3, "install", { source: "x" }), request(4, "note.list"),
  ]);
  assert.deepEqual(replies.map(reply => [reply.id, reply.ok, reply.error?.code]), [
    [null, false, "bad-request"], [null, false, "bad-request"], [1, false, "bad-request"],
    [2, false, "bad-request"], [3, false, "not-available"], [4, true, undefined],
  ]);
}));
