import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";

export async function qualifyBrowser(root: string, consumer: string): Promise<object> {
  const packagePath = join(consumer, "node_modules/@private/c6a-resolver-spike/dist");
  for (const [entry, filename, invoke] of [["packed-browser", "consumer.js", "runBrowser"], ["worker-browser", "worker.js", "attachWorker"]] as const) {
    const contents = [
      'import * as api from "@private/c6a-resolver-spike";',
      'import { ' + invoke + ' } from "./ts/' + entry + '.ts";',
      'await ' + invoke + '(api);',
      "",
    ].join("\n");
    await build({ absWorkingDir: root, stdin: { contents, resolveDir: root, sourcefile: entry + "-bootstrap.ts", loader: "ts" }, outfile: join(consumer, filename),
      bundle: true, format: "esm", platform: "browser", target: "chrome159", alias: { "@private/c6a-resolver-spike": join(packagePath, "index.js") } });
  }
  const files = new Map<string, { readonly type: string; readonly bytes: string | Uint8Array }>([
    ["/", { type: "text/html", bytes: '<!doctype html><meta charset="utf-8"><script type="module" src="/consumer.js"></script>' }],
    ["/consumer.js", { type: "text/javascript", bytes: await readFile(join(consumer, "consumer.js")) }],
    ["/worker.js", { type: "text/javascript", bytes: await readFile(join(consumer, "worker.js")) }],
    ["/solver.wasm", { type: "application/wasm", bytes: await readFile(join(packagePath, "solver.wasm")) }],
  ]);
  const server = createServer((request, response) => {
    const file = files.get(request.url ?? "/");
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin"); response.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    if (file === undefined) { response.writeHead(404).end(); return; }
    response.setHeader("Content-Type", file.type); response.end(file.bytes);
  });
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    const address = server.address();
    if (address === null || typeof address === "string") { throw new Error("browser-fixture-address-invalid"); }
    const executablePath = process.env["C6A_CHROMIUM"];
    browser = await chromium.launch({ headless: true, ...(executablePath === undefined ? {} : { executablePath }), args: ["--no-sandbox"] });
    const page = await browser.newPage();
    const workerCloses: Promise<void>[] = []; let nativeWorkerCloseCount = 0;
    page.on("worker", worker => { workerCloses.push(new Promise<void>(resolve => {
      worker.once("close", () => { nativeWorkerCloseCount += 1; resolve(); });
    })); });
    await page.goto("http://127.0.0.1:" + String(address.port) + "/");
    await page.waitForFunction(() => window.__c6aResult !== undefined || window.__c6aError !== undefined, undefined, { timeout: 60_000 });
    const outcome = await page.evaluate(() => ({ result: window.__c6aResult, error: window.__c6aError }));
    if (outcome.error !== undefined) { throw new Error("browser-corpus-failed:" + outcome.error); }
    if (workerCloses.length !== 2) { throw new Error("browser-worker-contexts-not-observed"); }
    await Promise.race([Promise.all(workerCloses), new Promise<never>((_, reject) => {
      const alarm = setTimeout(() => { reject(new Error("browser-worker-close-not-observed")); }, 5_000); alarm.unref();
    })]);
    return { status: "passed", version: browser.version(), nativeWorkerCloseCount, packageBytes: "same-installed-archive", result: outcome.result };
  } finally {
    await browser?.close(); server.closeAllConnections();
    await new Promise<void>((resolve, reject) => { server.close(cause => { if (cause) { reject(cause); } else { resolve(); } }); });
  }
}
