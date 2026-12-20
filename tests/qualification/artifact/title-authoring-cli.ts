import { argv } from "node:process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runTitleAuthoringAction } from "./authoring-actions.ts";

// Lazy loaders for captured public module bytes are injected by the existing kit producer.
declare const loadTitleAuthorContract: () => Promise<unknown>;
declare const loadTitleTestCoordinator: () => Promise<unknown>;
declare const expectedTitleRuntimeDigest: string | undefined;

try {
  const result = await runTitleAuthoringAction(dirname(fileURLToPath(import.meta.url)), argv.slice(2),
    loadTitleAuthorContract, loadTitleTestCoordinator, expectedTitleRuntimeDigest);
  console.log(JSON.stringify({ ...result, measurement: {
    authorToolCalls: 1, factBytes: Buffer.byteLength(JSON.stringify(result)),
    modelContextBytes: "not-observed", manualFixes: "not-observed",
  } }));
  if (result.status === "refused" || result.status === "unknown") process.exitCode = 1;
} catch {
  process.exitCode = 1;
  console.error(JSON.stringify({ status: "refused", profile: "title-rule-authoring-test-v1",
    reason: "authoring-input-or-integrity-failed", measurement: {
      authorToolCalls: 1, factBytes: 0, modelContextBytes: "not-observed", manualFixes: "not-observed",
    } }));
}
