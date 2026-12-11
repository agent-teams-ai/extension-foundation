import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const executor = createProcessExecutor(createNodeProcessAdapter());
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../packages/artifact-planner");
const built = await executor.run({ command: "pnpm", args: ["run", "build"], cwd: packageRoot, timeoutMs: 660_000,
  strictUtf8: true, maxCaptureBytesTotal: 4_194_304 });
if (built.exitCode !== 0 || built.signal !== null) throw new Error("maintained-planner-build-failed");
