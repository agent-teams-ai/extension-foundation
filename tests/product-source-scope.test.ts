import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parse } from "yaml";
import { verifyProductSourceEvidence, verifyProductSourceRecord } from "../architecture/checks/product-source-evidence.mjs";

const directory = "docs/qualification/module-system-v1-productization/";
const retainedPath = `${directory}consumer-source-evidence.retained-20260828.yaml`;
const retainedSha256 = "b5500241f90c6deca43c3013944b9f1d8782d59e4537be3745f8ddde33f8bf51";
const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const object = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
const yaml = async (path: string): Promise<Record<string, unknown>> => object(parse(await read(path)));

test("active source custody excludes the frozen product and preserves every other pin", async () => {
  const retainedText = await read(retainedPath);
  assert.equal(createHash("sha256").update(retainedText).digest("hex"), retainedSha256);
  const retained = object(parse(retainedText));
  const original = object(retained.products);
  const current = await yaml(`${directory}consumer-source-evidence.yaml`);
  assert.deepEqual(current, { ...retained, products: { orchestrator: original.orchestrator, frontend: original.frontend } });
});

test("a frozen identity refuses before any repository access, including archived input", async () => {
  const retained = await yaml(retainedPath);
  const products = object(retained.products);
  const frozen = object(products.agentRuntime);
  const nowhere = "/TEST/source-custody-must-not-be-opened";
  const refused = { code: "E-FROZEN-SOURCE" };
  for (const repository of ["agent-teams-ai/agent-runtime", "Agent-Teams-AI/Agent-Runtime.git"]) {
    await assert.rejects(verifyProductSourceRecord("archived", { ...frozen, repository }, nowhere), refused);
  }
  await assert.rejects(verifyProductSourceRecord("agentRuntime", { ...frozen, repository: "example/product" }, nowhere), refused);
  // The active key sorts first. The entire inventory must refuse before even its Git I/O starts.
  await assert.rejects(verifyProductSourceEvidence({
    ...retained, products: { frontend: products.frontend, zzFrozen: frozen },
  }, { frontend: nowhere, zzFrozen: nowhere }), refused);
});

test("the source workflow runs the policy before only the two active checkouts", async () => {
  const source = await read(".github/workflows/ci.yml");
  assert.doesNotMatch(source, /agent-runtime|agentRuntime|AGENT_RUNTIME_SOURCE/u);
  const workflow = object(parse(source));
  const job = object(object(workflow.jobs)["product-sources"]);
  assert.ok(Array.isArray(job.steps));
  const steps = job.steps.map((value: unknown) => object(value));
  const external = steps.filter((step) => String(step.uses).startsWith("actions/checkout@")
    && step.with !== undefined && object(step.with).repository !== undefined);
  assert.deepEqual(external.map((step) => object(step.with).repository).sort(),
    ["777genius/agent-teams-ai", "agent-teams-ai/agent-teams-orchestrator"]);
  const policy = steps.findIndex((step) => step.run === "pnpm qualification:product-sources:policy");
  assert.ok(policy >= 0 && external.every((step) => steps.indexOf(step) > policy));
  const verify = steps.find((step) => typeof step.run === "string" && step.run.includes("--repository"));
  assert.ok(verify !== undefined && typeof verify.run === "string");
  assert.match(verify.run, /--repository orchestrator=/u);
  assert.match(verify.run, /--repository frontend=/u);
  assert.equal((verify.run.match(/--repository /gu) ?? []).length, 2);
});

test("fast and full architecture gates keep the executable source policy", async () => {
  const manifest: unknown = JSON.parse(await read("package.json"));
  const scripts = object(object(manifest).scripts);
  assert.equal(scripts["qualification:product-sources:policy"], "node --test tests/product-source-scope.test.ts");
  for (const name of ["architecture:check", "architecture:check:fast"]) {
    const command = scripts[name];
    assert.ok(typeof command === "string");
    assert.ok(command.split("&&").map((part) => part.trim()).includes("pnpm qualification:product-sources:policy"));
  }
});
