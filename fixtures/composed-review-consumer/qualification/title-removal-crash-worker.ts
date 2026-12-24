import { recoverSyntheticTitleRemoval } from "./title-installation-removal.ts";

const [root, cutText] = process.argv.slice(2);
if (root === undefined || cutText === undefined) throw new Error("TEST root and cut required");
const cut = Number(cutText);
if (cutText !== "directory" && (!Number.isInteger(cut) || cut < 1 || cut > 6)) throw new Error("Invalid TEST cut");
let writes = 0;
await recoverSyntheticTitleRemoval(root, { installation: "TEST/crash", domainId: "TEST/crash" }, true, {
  afterStage: async () => { if (++writes === cut) process.kill(process.pid, "SIGKILL"); },
  afterDirectoryIntent: async () => { if (cutText === "directory") process.kill(process.pid, "SIGKILL"); },
});
throw new Error("Expected staged-write crash was not reached");
