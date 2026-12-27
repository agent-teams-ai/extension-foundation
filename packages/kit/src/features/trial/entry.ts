/** Eval has its module location in cwd, so this import uses the trial project's installed public entry. */
export const trialEntry = (marker: string, progress: string): string => [
  'import { writeFileSync } from "node:fs"',
  'import { readFile } from "node:fs/promises"',
  'import { stdout } from "node:process"',
  'let consoleBytes = 0; let consoleCut = false',
  'for (const name of ["log", "info", "warn", "error", "debug", "trace", "dir", "table", "assert", "time", "timeEnd", "timeLog", "count", "countReset", "clear", "group", "groupEnd", "groupCollapsed", "dirxml"]) console[name] = (...values) => {',
  '  for (const value of values) { const bytes = typeof value === "string" ? Buffer.byteLength(value) : 200; consoleBytes += Math.min(bytes, 65537); if (consoleBytes > 65536) { consoleCut = true; consoleBytes = 65536 } }',
  '}',
  'const { runTrial } = await import("@extension-foundation/host/trial")',
  'const request = JSON.parse(await readFile(process.argv[1], "utf8"))',
  `const answer = await runTrial(request, { step: (at) => writeFileSync(${JSON.stringify(progress)}, JSON.stringify({ kind: "trial-progress", at })) })`,
  // Console text may contain secrets. Keep only its bounded byte count, never its contents.
  'if (consoleCut) { answer.complete = false; answer.omitted.entries++ }',
  `stdout.write(${JSON.stringify(marker)} + JSON.stringify(answer) + "\\n")`,
].join("\n")
