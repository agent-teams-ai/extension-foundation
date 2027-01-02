// Negative control child: mirrors the Notes main.ts startup-cleanup-pending boundary.
// It reports a pending cleanup on stderr and waits for its caller's channel EOF.
import { createInterface } from 'node:readline'
process.stderr.write('{"code":"notes-startup-cleanup-pending"}\n')
for await (const _line of createInterface({ input: process.stdin, crlfDelay: Infinity })) { /* no commands admitted */ }
process.stderr.write('{"code":"notes-cleanup-pending"}\n')
process.exitCode = 1
