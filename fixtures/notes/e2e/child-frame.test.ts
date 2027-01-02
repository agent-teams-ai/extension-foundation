import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { relayChildFrame } from "../desktop/child-frame.ts";

test("a live Node refusal closes only its routed page instead of leaving it connecting", async () => {
  const directory = await mkdtemp(join(tmpdir(), "notes-refused-"));
  const source = new URL("../src/connections.ts", import.meta.url).href;
  const entry = join(directory, "node.ts");
  await writeFile(entry, `import { connectionLines } from ${JSON.stringify(source)};
const bridge = connectionLines({ by: {kind:'person',id:'local'}, send: value => process.stdout.write(JSON.stringify(value)+'\\n'),
area: { connect: async () => { throw new Error('authentication-refused'); } } });
await bridge.receive('{"kind":"connect","connection":7}');
`);
  const child = spawn(process.execPath, [entry], { stdio: ["ignore", "pipe", "pipe"] });
  const ended = once(child, "exit");
  let error = "";
  child.stderr.on("data", bytes => { error += String(bytes); });
  const routes = new Map([[7, "page-A"], [8, "page-B"]]);
  const closed: string[] = [];
  try {
    for await (const line of createInterface({ input: child.stdout })) relayChildFrame(line, (id, frame) => {
      const page = routes.get(id);
      if (frame === undefined && page !== undefined) { routes.delete(id); closed.push(page); }
    });
    const [code] = await ended;
    assert.equal(code, 0, error);
    assert.deepEqual(closed, ["page-A"]);
    assert.equal(routes.has(7), false);
    assert.equal(routes.get(8), "page-B");
  } finally { await rm(directory, { recursive: true, force: true }); }
});
