import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { pairedInbox, pairedSend } from './workspace-paired-channel.ts'

test('paired TEST channel admits one command and EOF', async () => {
  const stream = new PassThrough(), inbox = pairedInbox(stream, 1, true)
  pairedSend(stream, { id: 1, command: 'start' })
  assert.deepEqual(await inbox.take(), { id: 1, command: 'start' })
  inbox.done(); stream.end()
  assert.equal(await inbox.take(), undefined)
})

test('paired TEST channel rejects overlap and oversized frames', async () => {
  const stream = new PassThrough(), inbox = pairedInbox(stream, 1, true)
  pairedSend(stream, { id: 1, command: 'start' })
  await inbox.take()
  pairedSend(stream, { id: 2, command: 'action' })
  inbox.done()
  await assert.rejects(inbox.take(), /paired-command-overlap/)
  stream.destroy()
  const large = new PassThrough(), bounded = pairedInbox(large, 1, true)
  large.write(Buffer.alloc(16 * 1024 + 1, 97))
  await assert.rejects(bounded.take(), /paired-frame-too-large/)
  large.destroy()
})
