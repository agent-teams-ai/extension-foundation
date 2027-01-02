// OLDA-23 C3.3 carrier. Sole owner of the installed Notes child's stdin channel.
// The carrier spawns the child with a pipe it keeps open and only releases it
// (stdin EOF) after it has observed the child alive while holding a pending
// cleanup marker. A deadline alone never releases the channel.
import { spawn } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
if (args.length === 0) throw new Error('carrier-command-required')
const [command, ...rest] = args
const logs = process.env['C33_CARRIER_LOGS'] ?? '.'
const holdMs = Number(process.env['C33_HOLD_MS'] ?? '3000')
const waitMs = Number(process.env['C33_WAIT_MS'] ?? '900000')
const marker = /c33-cleanup-pending|notes-cleanup-pending|notes-startup-cleanup-(pending|unresolved)/u

const out = join(logs, 'carrier.stdout.log')
const err = join(logs, 'carrier.stderr.log')
const say = line => { process.stdout.write(`carrier: ${line}\n`); appendFileSync(err, `carrier: ${line}\n`) }
const alive = () => { try { process.kill(child.pid, 0); return true } catch { return false } }
const sleep = ms => new Promise(r => setTimeout(r, ms))

const child = spawn(command, rest, { stdio: ['pipe', 'pipe', 'pipe'], env: process.env })
writeFileSync(join(logs, 'carrier.child.json'), JSON.stringify({ pid: child.pid, command, args: rest }) + '\n')
say(`spawned child pid=${child.pid} channel=pipe-stdin retained`)

const pending = []
const watch = (chunk, sink, name) => {
  appendFileSync(sink, chunk)
  for (const line of String(chunk).split('\n')) if (marker.test(line)) {
    pending.push(line.trim()); say(`${name} marker ${line.trim()}`)
    if (!holding) void hold().catch(error => { say(`hold failed ${error}`); process.exitCode = 4 })
  }
}

let released = false, holding = false, exit
const release = () => { if (!released) { released = true; say('releasing stdin (EOF) after observed hold'); child.stdin.end() } }
const closed = new Promise(resolve => child.once('close', (code, signal) => { exit = { code, signal }; resolve(exit) }))

async function hold() {
  holding = true
  await sleep(holdMs)
  say(`hold ${holdMs}ms: child alive=${alive()} markers=${pending.length}`)
  writeFileSync(join(logs, 'carrier.pending.json'), JSON.stringify({ pid: child.pid, pending, observedAlive: alive() }) + '\n')
  await sleep(holdMs)
  say(`hold ${holdMs}ms more: child alive=${alive()} (never killed)`)
  release()
}

child.stdout.on('data', chunk => watch(chunk, out, 'stdout'))
child.stderr.on('data', chunk => watch(chunk, err, 'stderr'))

const deadline = setTimeout(() => { say(`waited ${waitMs}ms; child alive=${alive()}; refusing to abandon the channel`); process.exitCode = 5 }, waitMs)
const { code, signal } = await closed
clearTimeout(deadline)
const settled = code === 0 && pending.length === 0
say(`verdict exit=${code} signal=${signal} released=${released} markers=${pending.length} settled=${settled}`)
process.exitCode = settled ? 0 : (code === 0 ? 3 : (code ?? 1))
