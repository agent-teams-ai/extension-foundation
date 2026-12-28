import assert from "node:assert/strict";
import test from "node:test";
import { applicationCloser } from "../src/close-application.ts";

test("the application stops both owners synchronously and retains SQLite through pending or failed cleanup", async () => {
  let stopped = false;
  let database = 0;
  let phase = "failure";
  const close = applicationCloser({
    before: async () => ({ complete: phase === "done", settled: phase === "done", debts: [] }),
    host: () => { stopped = true; return phase === "failure" ? Promise.reject(new Error("failed")) : Promise.resolve({ complete: phase === "done", settled: phase === "done", debts: [] }); },
    database: async () => { database += 1; },
  });
  const first = close();
  assert.equal(stopped, true);
  await assert.rejects(first);
  assert.equal(database, 0);
  phase = "pending";
  assert.equal((await close()).settled, false);
  assert.equal(database, 0);
  phase = "done";
  await close(); await close();
  assert.equal(database, 1);
});
