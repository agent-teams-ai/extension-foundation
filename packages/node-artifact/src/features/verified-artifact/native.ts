import { execFile, type ChildProcess, type ExecFileException } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { ArtifactError, ArtifactNativeCommandError, type ArtifactNativeCommandFacts, type NativeExecutable, type Sha256 } from "./contracts.ts";
import { isDigest } from "./manifest.ts";

export function sha256(bytes: Uint8Array | string): Sha256 {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

export async function inspectExecutable(tool: NativeExecutable, label: "oras" | "cosign", timeout: number): Promise<void> {
  if (!isAbsolute(tool.path) || !isDigest(tool.digest)) throw new ArtifactError("artifact.input", "Native tool requires an absolute path and digest");
  try {
    const info = await lstat(tool.path);
    if (!info.isFile() || info.isSymbolicLink() || sha256(await readFile(tool.path)) !== tool.digest) {
      throw new ArtifactError("artifact.tool", "Native executable identity differs from the selected tool");
    }
  } catch (error) {
    if (error instanceof ArtifactError) throw error;
    throw new ArtifactError("artifact.tool", "Selected native executable is unavailable");
  }
  const result = await command(tool.path, ["version"], timeout, 16 * 1024, "artifact.tool");
  const expected = label === "oras" ? /Version:\s+1\.4\.0(?:\s|$)/ : /GitVersion:\s+v3\.1\.6(?:\s|$)/;
  if (!expected.test(result.toString("utf8"))) throw new ArtifactError("artifact.tool", "Unsupported native tool version");
}

function spawnCode(value: unknown): ArtifactNativeCommandFacts["spawnCode"] {
  switch (value) {
    case "ENOENT": case "EACCES": case "EPERM": case "EAGAIN": case "ENOMEM":
    case "EMFILE": case "ENFILE": case "E2BIG": case "ENOEXEC": return value;
    default: return "unknown";
  }
}

function observedSignal(value: unknown): ArtifactNativeCommandFacts["signal"] {
  switch (value) {
    case null: return null;
    case "SIGHUP": case "SIGINT": case "SIGQUIT": case "SIGILL": case "SIGTRAP": case "SIGABRT": case "SIGIOT":
    case "SIGBUS": case "SIGFPE": case "SIGKILL": case "SIGUSR1": case "SIGSEGV": case "SIGUSR2": case "SIGPIPE":
    case "SIGALRM": case "SIGTERM": case "SIGSTKFLT": case "SIGCHLD": case "SIGCONT": case "SIGSTOP": case "SIGTSTP":
    case "SIGTTIN": case "SIGTTOU": case "SIGURG": case "SIGXCPU": case "SIGXFSZ": case "SIGVTALRM": case "SIGPROF":
    case "SIGWINCH": case "SIGIO": case "SIGPOLL": case "SIGPWR": case "SIGSYS": case "SIGUNUSED": return value;
    default: return "unknown";
  }
}

/** No shell, CLI passwords or tool output in public errors. Exact binary capture stays with this owner. */
export function command(executable: string, args: readonly string[], timeout: number, maxBytes: number,
  code: "artifact.tool" | "artifact.transport" | "artifact.signature", input?: Uint8Array): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let inputFailed = false;
    let settled = false;
    let spawned = false;
    let deadlineExceeded = false;
    let commandError: ExecFileException | null | undefined;
    let output: Buffer | undefined;
    let child: ChildProcess;
    try {
      child = execFile(executable, [...args], { encoding: "buffer", killSignal: "SIGKILL", maxBuffer: maxBytes, windowsHide: true }, (error, stdout) => {
        // execFile may invoke this callback from its error handler before close.
        // Keep its raw error and captured bytes private until actual custody ends.
        commandError = error;
        output = stdout;
      });
    } catch (error) {
      reject(new ArtifactNativeCommandError(code, {
        exitCode: null, signal: null,
        spawnCode: spawnCode(error !== null && typeof error === "object" && "code" in error ? error.code : undefined),
        deadlineExceeded: false, outputLimitExceeded: false, stdinFailed: false, terminationSignalSent: false,
      }));
      return;
    }
    const terminate = (): void => {
      child.stdout?.destroy();
      child.stderr?.destroy();
      try { child.kill("SIGKILL"); }
      catch { /* A failed signal is not exit; the close event still owns settlement. */ }
    };
    // An owned deadline distinguishes this request from an externally sent signal.
    // It also bounds pending capture when the process has exited but a pipe remains open.
    const deadline = setTimeout(() => {
      if (!settled) { deadlineExceeded = true; terminate(); }
    }, timeout);
    child.once("spawn", () => { spawned = true; });
    child.once("close", (exitCode: number | null, signal: NodeJS.Signals | null) => {
      settled = true;
      clearTimeout(deadline);
      if (commandError !== null || inputFailed || deadlineExceeded || output === undefined) {
        reject(new ArtifactNativeCommandError(code, {
          exitCode: spawned && exitCode !== null && Number.isInteger(exitCode) && exitCode >= 0 && exitCode <= 255 ? exitCode : null,
          signal: observedSignal(signal),
          spawnCode: spawned ? null : spawnCode(commandError?.code),
          deadlineExceeded, outputLimitExceeded: commandError?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER",
          stdinFailed: inputFailed, terminationSignalSent: child.killed,
        }));
      } else resolve(output);
    });
    // The verifier reads captured manifest bytes from stdin, never a later path.
    // A failed write requests termination, but only the close event settles
    // custody. Staging must never be removed while this command still runs.
    child.stdin?.on("error", () => {
      if (!settled) { inputFailed = true; terminate(); }
    });
    child.stdin?.end(input);
  });
}
