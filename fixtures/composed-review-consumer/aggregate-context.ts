import assert from "node:assert/strict";
import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { InvocationOutcome, UpdateHandle, UpdateLimits } from "live-module-updates";
import { createReviewAuthority } from "./authority.js";
import { captureReviewCandidates, reviewCompatibility } from "./candidate.js";
import type { CapturedReviewCandidate, ComposedReviewInputs, ReviewCheckpoint, ReviewResult } from "./contracts.js";
import { invocationBarriers } from "./controls.js";
import { constructReviewRuntime, type ReviewRuntime } from "./initial-owner.js";
import type { NativeReviewBudget, ReviewEnvironment } from "./native-resource.js";
import { createReviewPreparation } from "./preparation.js";

export interface AggregateReviewInputs extends ComposedReviewInputs {
  readonly activeCheckpointPath: string;
  readonly userDataPath: string;
}

export interface AggregateOwner {
  readonly runtime: ReviewRuntime;
  readonly host: ReturnType<typeof createReviewAuthority>;
  readonly barriers: ReturnType<typeof invocationBarriers>;
  readonly environment: ReviewEnvironment;
}

export interface AggregateContext {
  readonly input: AggregateReviewInputs;
  readonly directory: string;
  readonly borrowed: Awaited<ReturnType<typeof open>>;
  readonly captured: Awaited<ReturnType<typeof captureReviewCandidates>>;
  readonly witness: { evaluations: number; effects: number };
  readonly owners: AggregateOwner[];
  readonly environments: ReviewEnvironment[];
}

/** New runtime identity/configuration, retaining the exact previously verified bytes. */
export function candidateFor(source: CapturedReviewCandidate, generationId: string, limit?: number): CapturedReviewCandidate {
  const configuredSettings = limit === undefined ? source.configuredSettings : Object.freeze({ limit });
  return Object.freeze({ ...source, configuredSettings,
    description: Object.freeze({ ...source.description, generationId,
      closureId: configuredSettings === undefined ? source.artifact.facts.digest
        : `${source.artifact.facts.digest}/review-limit/${configuredSettings.limit}` }) });
}

/** TEST wiring only: construction and all work/retirement remain with GM/Effect/LMU. */
export async function openAggregateOwner(context: AggregateContext, input: {
  readonly domainId: string;
  readonly candidates: readonly CapturedReviewCandidate[];
  readonly budget: NativeReviewBudget;
  readonly limits?: UpdateLimits;
  readonly receiptCapacity?: number;
  readonly restored?: ReviewCheckpoint;
  readonly afterAcquire?: ReviewEnvironment["afterAcquire"];
  readonly beforeNativeClose?: ReviewEnvironment["beforeNativeClose"];
}) {
  const initial = input.candidates[0];
  assert.ok(initial);
  const host = createReviewAuthority(initial.description, input.restored,
    { domainId: input.domainId, receiptCapacity: input.receiptCapacity ?? 8 });
  const barriers = invocationBarriers();
  const environment: ReviewEnvironment = { directory: context.directory, borrowed: context.borrowed, records: [],
    observations: context.witness, budget: input.budget, beforeInvoke: barriers.beforeInvoke, mayEvaluate: host.mayEvaluate,
    receive: (candidate, finding) => {
      const accepted = host.receive(candidate, finding);
      if (accepted) context.witness.effects++;
      return accepted;
    },
    ...(input.afterAcquire === undefined ? {} : { afterAcquire: input.afterAcquire }),
    ...(input.beforeNativeClose === undefined ? {} : { beforeNativeClose: input.beforeNativeClose }) };
  context.environments.push(environment);
  const constructed = await constructReviewRuntime({ initial: initial.description, enabled: host.mayEvaluate,
    authority: host.authority, compatibility: reviewCompatibility(input.candidates),
    preparation: createReviewPreparation(input.candidates, environment),
    ...(input.limits === undefined ? {} : { limits: input.limits }) });
  assert.equal(constructed.status, "ready");
  if (constructed.status !== "ready") throw new Error("aggregate-enabled-startup-refused");
  const owner = { runtime: constructed.runtime, host, barriers, environment };
  context.owners.push(owner);
  return owner;
}

export function start(owner: AggregateOwner, candidate: CapturedReviewCandidate, attemptId = candidate.description.generationId): UpdateHandle {
  const update = owner.runtime.startUpdate({ attemptId, candidate: candidate.description });
  assert.equal(update.status, "started");
  return update.handle;
}

export function useful(outcome: InvocationOutcome<ReviewResult>, generationId: string, limit: number, published = false, length = 90) {
  assert.equal(outcome.status, "returned");
  if (outcome.status !== "returned") throw new Error("aggregate-review-not-returned", { cause: outcome });
  assert.equal(outcome.generationId, generationId);
  assert.deepEqual(outcome.value, { finding: `Title length ${length} exceeds ${limit}`, published });
}

export async function assertPhysicalClose(owner: AggregateOwner) {
  assert.equal(owner.runtime.inspect().ownershipReleased, true);
  for (const value of owner.environment.records) {
    assert.equal(value.file.fd, -1);
    assert.equal(value.closeAttempts, 1);
    assert.equal(value.releases, 1);
    await assert.rejects(value.file.stat(), { code: "EBADF" });
  }
  await owner.environment.borrowed.stat();
}

export async function closeOwner(owner: AggregateOwner) {
  assert.equal((await owner.runtime.close()).complete, true);
  await assertPhysicalClose(owner);
}

/** Finite fixture cleanup owns no replacement operation or provider retry. */
export async function withAggregateContext<Value>(input: AggregateReviewInputs, run: (context: AggregateContext) => Promise<Value>) {
  const previousWitness = Object.getOwnPropertyDescriptor(globalThis, "efReviewWitness");
  const witness = { evaluations: 0, effects: 0 };
  const initializerProbe = { evaluations: 0, effects: 0 };
  Object.defineProperty(globalThis, "efReviewWitness", { value: initializerProbe, configurable: true, writable: true });
  const directory = await mkdtemp(join(input.stagingRoot, "aggregate-review-"));
  const borrowed = await open(input.userDataPath, "r");
  const owners: AggregateOwner[] = [];
  const environments: ReviewEnvironment[] = [];
  try {
    const originalUserBytes = await readFile(input.userDataPath);
    const captured = await captureReviewCandidates(input);
    assert.deepEqual(witness, { evaluations: 0, effects: 0 });
    assert.deepEqual(initializerProbe, { evaluations: 0, effects: 0 });
    const result = await run({ input, directory, borrowed, captured, witness, owners, environments });
    assert.deepEqual(await readFile(input.userDataPath), originalUserBytes);
    await borrowed.stat();
    return result;
  } finally {
    for (const owner of owners) owner.barriers.releaseAll();
    try { await Promise.all(owners.map(owner => owner.runtime.close())); }
    finally {
      // A deliberately failed Scope has no qualified retry. Close only its same
      // original FD for hygiene; never refund its permit or rewrite LMU evidence.
      for (const environment of environments) for (const value of environment.records) {
        if (value.file.fd >= 0) await value.file.close();
      }
      await borrowed.close();
      await rm(directory, { recursive: true, force: true });
      if (previousWitness === undefined) Reflect.deleteProperty(globalThis, "efReviewWitness");
      else Object.defineProperty(globalThis, "efReviewWitness", previousWitness);
    }
  }
}
