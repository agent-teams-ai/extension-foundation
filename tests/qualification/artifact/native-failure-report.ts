const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** One fixture-owned finite diagnostic protocol; arbitrary subprocess output stays private. */
export function nativeFailureDiagnostic(output: unknown): string | undefined {
  if (typeof output !== "string" || output.length > 1_024 || Buffer.byteLength(output) > 1_024) return undefined;
  let value: unknown;
  try { value = JSON.parse(output); } catch { return undefined; }
  if (!object(value) || Object.keys(value).sort().join(",") !== "facts,origin,phase,tag"
    || value.tag !== "ef-installed-native-failure/v1" || !object(value.facts)
    || (value.origin !== "direct" && value.origin !== "assertion-actual")
    || (value.phase !== "artifact.tool" && value.phase !== "artifact.transport" && value.phase !== "artifact.signature")) return undefined;
  if (Object.keys(value.facts).sort().join(",") !== "deadlineExceeded,exitCode,outputLimitExceeded,signal,spawnCode,stdinFailed,terminationSignalSent") return undefined;
  const { exitCode, signal, spawnCode, deadlineExceeded, outputLimitExceeded, stdinFailed, terminationSignalSent } = value.facts;
  if (exitCode !== null && (typeof exitCode !== "number" || !Number.isInteger(exitCode) || exitCode < 0 || exitCode > 255)) return undefined;
  if (signal !== null && (typeof signal !== "string" || ![
    "SIGHUP", "SIGINT", "SIGQUIT", "SIGILL", "SIGTRAP", "SIGABRT", "SIGIOT", "SIGBUS", "SIGFPE", "SIGKILL", "SIGUSR1",
    "SIGSEGV", "SIGUSR2", "SIGPIPE", "SIGALRM", "SIGTERM", "SIGSTKFLT", "SIGCHLD", "SIGCONT", "SIGSTOP", "SIGTSTP",
    "SIGTTIN", "SIGTTOU", "SIGURG", "SIGXCPU", "SIGXFSZ", "SIGVTALRM", "SIGPROF", "SIGWINCH", "SIGIO", "SIGPOLL", "SIGPWR",
    "SIGSYS", "SIGUNUSED", "unknown",
  ].includes(signal))) return undefined;
  if (spawnCode !== null && (typeof spawnCode !== "string" || ![
    "ENOENT", "EACCES", "EPERM", "EAGAIN", "ENOMEM", "EMFILE", "ENFILE", "E2BIG", "ENOEXEC", "unknown",
  ].includes(spawnCode))) return undefined;
  if ([deadlineExceeded, outputLimitExceeded, stdinFailed, terminationSignalSent].some(flag => typeof flag !== "boolean")) return undefined;
  return JSON.stringify({ tag: "ef-installed-native-failure/v1", origin: value.origin, phase: value.phase,
    facts: { exitCode, signal, spawnCode, deadlineExceeded, outputLimitExceeded, stdinFailed, terminationSignalSent } });
}


export function installedNativeFailureDiagnostic(error: unknown): string | undefined {
  if (!(error instanceof Error) || !("stdout" in error)) return undefined;
  return nativeFailureDiagnostic(error.stdout);
}
