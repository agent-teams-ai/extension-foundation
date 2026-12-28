import { copyFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { verifyBrowserBundle } from "./bundle-policy.ts";

const directory = fileURLToPath(new URL(".", import.meta.url));
const application = fileURLToPath(new URL("..", import.meta.url));
const executor = createProcessExecutor(createNodeProcessAdapter());
for (const configuration of ["tsconfig.build.json", "tsconfig.json", "tsconfig.preload.json", "tsconfig.renderer.json"]) {
  const checked = await executor.run({ command: process.execPath,
    args: [join(application, "node_modules/typescript/bin/tsc"), "--project", join(directory, configuration), "--pretty", "false"],
    cwd: application, timeoutMs: 120000, strictUtf8: true, maxCaptureBytesTotal: 4194304,
  });
  if (checked.exitCode !== 0) throw new Error("notes-desktop-typecheck-failed\n" + checked.stdout + checked.stderr);
}
const output = await build({ entryPoints: [join(directory, "renderer.tsx")], outfile: join(directory, "out/renderer.js"),
  bundle: true, platform: "browser", format: "esm", target: "es2024", jsx: "automatic", metafile: true, write: false,
});
verifyBrowserBundle(output.metafile, true);
const client = await build({ stdin: { contents: 'export { createPluginClient } from "@extension-foundation/host/client";', resolveDir: application },
  bundle: true, platform: "browser", format: "esm", target: "es2024", metafile: true, write: false });
verifyBrowserBundle(client.metafile);
if (output.outputFiles.length !== 1) throw new Error("notes-renderer-output-required");
const renderer = output.outputFiles[0];
if (renderer === undefined) throw new Error("notes-renderer-output-required");
await writeFile(join(directory, "out/renderer.js"), renderer.contents);
await copyFile(join(directory, "index.html"), join(directory, "out/index.html"));
