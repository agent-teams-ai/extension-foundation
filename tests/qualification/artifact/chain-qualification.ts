import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execPath } from "node:process";
import { compile } from "./author-project.ts";
import { runFile } from "./native-tools.ts";
import type { ChainInputs } from "../../fixtures/packaged-artifact/title-chain-inputs.ts";

/** Reuses the existing independently installed composed Review TEST Host and its archives. */
export async function qualifyTitleChain(repository: string, host: string, inputs: ChainInputs) {
  await writeFile(join(host, "chain-inputs.ts"),
    'import type { ChainInputs } from "./fixtures/composed-review-consumer/chain-consumer.js";\n' +
    "export const inputs = " + JSON.stringify(inputs) + " satisfies ChainInputs;\n", { flag: "wx" });
  const compilerInputs = await compile(join(repository, "node_modules/typescript/bin/tsc"), host,
    ["chain-inputs.ts", "fixtures/composed-review-consumer/chain-consumer.ts"], true);
  const executed = await runFile(execPath, ["--input-type=module", "-e",
    'import { observeTitleChain } from "./output/fixtures/composed-review-consumer/chain-consumer.js"; ' +
    'import { inputs } from "./output/chain-inputs.js"; ' +
    'console.log(JSON.stringify({ pid: process.pid, observed: await observeTitleChain(inputs) }));'],
  { cwd: host, timeout: 120_000, maxBuffer: 1024 * 1024 });
  assert.equal(executed.stderr, "");
  const evidence: unknown = JSON.parse(executed.stdout);
  assert.ok(evidence !== null && typeof evidence === "object" && "pid" in evidence && "observed" in evidence);
  assert.equal(typeof evidence.pid, "number");
  assert.ok(compilerInputs.every(path => !path.startsWith(join(repository, "packages") + "/")));
  return { ...evidence, compilerInputs };
}
