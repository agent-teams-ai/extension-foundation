import assert from 'node:assert/strict';
import { closeSync, fstatSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { matchPointContributions } from '@extension-foundation/core';
import { assemblyFor, declareModule, defineContract, implement } from '@get-modular/assembly';
import { required } from '@get-modular/core';
import { createUpdateRuntime } from 'live-module-updates';

const root = mkdtempSync(join(tmpdir(), 'scale-assembled-host-'));
const resources = new Set(); const identities = []; const hosts = [];
const state = { validations: 0, factories: {}, acquired: 0, closed: 0, useful: 0 };
const captured = Promise.withResolvers(); const release = Promise.withResolvers();
const complete = { complete: true, settled: true, debts: [] };
const Point = defineContract()({ id: 'test/value-port', revision: 1 });
const owner = { authority: 'second-test-host', path: ['sample'] };
const provideDecl = declareModule({ moduleId: 'test/provider', implementationId: 'test/provider', owner, provides: [Point.provide()], slots: [] });
const consumeDecl = declareModule({ moduleId: 'test/consumer', implementationId: 'test/consumer', owner, provides: [], slots: [Point.slot('value', required())] });
const extensionPoint = { id: 'sample/value', revision: 1, contracts: [{ operation: 'add', id: 'sample/settings', revision: 1,
  validate: value => { state.validations++; return typeof value === 'object' && value !== null && typeof value.value === 'string'; } }] };
const contribution = value => ({ schemaVersion: 2, id: 'sample/value-entry', extensionPoint: { id: 'sample/value', revision: 1 },
  contract: { id: 'sample/settings', revision: 1 }, operation: 'add', required: true, payload: { value } });
const candidate = generationId => ({ generationId, closureId: `test/${generationId}`, contract: { id: 'test/value-port', revision: '1' }, profile: 'cooperative-operation-v1' });
async function generation(domain, version) {
  const accepted = matchPointContributions([contribution(`${domain}:${version}`)], [extensionPoint]);
  assert.equal(accepted.ok, true); assert.equal(accepted.selected.length, 1); assert.deepEqual(accepted.omitted, []);
  const value = accepted.selected[0].payload.value;
  const fd = openSync(join(root, `${domain}-${version}`), 'wx+');
  const identity = { fd, dev: undefined, ino: undefined }; resources.add(identity);
  try {
    writeFileSync(fd, value); const stat = fstatSync(fd); identity.dev = stat.dev; identity.ino = stat.ino;
    identities.push(identity); state.acquired++;
  } catch (cause) {
    try { closeSync(fd); resources.delete(identity); }
    catch (cleanup) { throw new AggregateError([cause, cleanup], 'acquisition and cleanup failed'); }
    throw cause;
  }
  let transferred = false;
  const close = async () => { assert.ok(resources.has(identity)); closeSync(fd); resources.delete(identity); state.closed++; return complete; };
  try {
    const provider = implement()(provideDecl, async () => {
      state.factories[domain] = (state.factories[domain] ?? 0) + 1;
      const port = { read: () => value };
      return { instance: port, capabilities: { [Point.id]: port } };
    });
    const consumer = implement()(consumeDecl, async ({ value: port }) => ({ instance: () => port.read(), capabilities: {} }));
    const plan = await assemblyFor().prepare({ profileId: 'test/second-host', modules: [provider, consumer], roots: { value: consumer } });
    assert.equal(plan.status, 'prepared', JSON.stringify(plan));
    const run = await plan.prepared.run({}); assert.equal(run.status, 'succeeded');
    transferred = true;
    return { invoke: async (_context, hold) => {
      const current = fstatSync(fd); assert.equal(current.dev, identity.dev); assert.equal(current.ino, identity.ino);
      state.useful++;
      if (hold) { captured.resolve(); await release.promise; }
      return run.roots.value();
    }, close };
  } finally { if (!transferred) await close(); }
}
async function host(domainId) {
  let head = { generationId: 'A', revision: '1' }; let receipt;
  const basis = 'test-basis';
  const authority = { read: () => ({ domainId, head: { ...head }, basis }), publish: request => {
    assert.equal(request.domainId, domainId); assert.equal(request.basis, basis); assert.deepEqual(request.expectedHead, head);
    const previousHead = head; head = { generationId: request.candidate.generationId, revision: '2' };
    receipt = { status: 'committed', request, previousHead, head }; return receipt;
  }, lookup: () => receipt ? { status: 'known', receipt } : { status: 'unknown' } };
  const first = await generation(domainId, 'A');
  try {
    const runtime = createUpdateRuntime({ domainId, authority,
      limits: { maxAttempts: 2, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 3 },
      compatibility: { check: ({ candidate: incoming }) => incoming.contract.revision === '1' ? { status: 'compatible' } : { status: 'refused', reason: 'unsupported-contract' } },
      initial: { candidate: candidate('A'), invoke: first.invoke, release: first.close },
      preparation: { open: context => { let next; return { prepare: async () => { next = await generation(domainId, context.request.candidate.generationId); return next; }, close: () => next ? next.close() : Promise.resolve(complete) }; } },
    });
    hosts.push(runtime); return runtime;
  } catch (error) { await first.close(); throw error; }
}
const started = performance.now();
try {
  // This negative control goes through public EF and refuses the entire input before payload validation or GM factories.
  const callsBefore = state.validations;
  const unknown = { ...contribution('bad'), id: 'sample/unknown-entry', extensionPoint: { id: 'sample/missing', revision: 1 } };
  const refusal = matchPointContributions([contribution('good'), unknown], [extensionPoint]);
  assert.equal(refusal.ok, false); assert.equal(refusal.reason, 'unknown-required-point');
  assert.equal(state.validations, callsBefore); assert.deepEqual(state.factories, {});
  const left = await host('left'); const right = await host('right');
  assert.equal((await right.invoke(false)).value, 'right:A');
  const old = left.invoke(true); await captured.promise;
  const update = left.startUpdate({ attemptId: 'A-to-B', candidate: candidate('B') }); assert.equal(update.status, 'started');
  assert.equal((await update.handle.firstPublication).status, 'committed'); assert.ok(update.handle.inspect().holds.includes('work'));
  assert.equal((await left.invoke(false)).value, 'left:B'); assert.equal((await right.invoke(false)).value, 'right:A');
  assert.deepEqual(state.factories, { left: 2, right: 1 }); assert.equal(resources.size, 3);
  release.resolve(); assert.equal((await old).value, 'left:A');
  assert.equal((await update.handle.completion).publication.status, 'committed'); assert.equal(resources.size, 2);
  for (const instance of hosts) { assert.equal((await instance.close()).complete, true); assert.equal(instance.inspect().ownershipReleased, true); }
  assert.equal(resources.size, 0); assert.equal(state.acquired, 3); assert.equal(state.closed, 3);
  for (const item of identities) {
    try { const actual = fstatSync(item.fd); assert.ok(actual.dev !== item.dev || actual.ino !== item.ino); }
    catch (error) { if (error.code !== 'EBADF') throw error; }
  }
  console.log(JSON.stringify({ status: 'passed', classification: 'independently-wired-in-process-TEST-host', domains: 2,
    ef: { selectedWholeCandidates: 3, negativeReason: refusal.reason, negativeValidatorCalls: 0 },
    gm: { compositions: 3, providerFactoryCalls: state.factories }, lmu: { oldHeldThroughNewPublication: true, siblingProviderRestarts: 0 },
    nativeFiles: { acquired: state.acquired, closed: state.closed, originalDescriptorsStillLive: 0 }, usefulCalls: state.useful,
    runtimeMs: performance.now() - started, maxRssKiB: process.resourceUsage().maxRSS, node: process.version,
    limitation: 'EF metadata matching and GM composition of synthetic in-process functions; no signed plugin artifact, isolation, 200 active plugins, or shared-graph verification.' }));
} finally {
  release.resolve();
  const closed = await Promise.allSettled(hosts.map(instance => instance.close()));
  if (closed.some(value => value.status === 'rejected') || resources.size !== 0) {
    console.error(JSON.stringify({ cleanupFailure: true, remainingResources: resources.size, preservedFixtureRoot: root })); process.exitCode = 1;
  } else rmSync(root, { recursive: true, force: true });
}
