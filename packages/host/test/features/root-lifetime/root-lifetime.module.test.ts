import assert from "node:assert/strict"
import test from "node:test"
import { declareModule } from "@get-modular/assembly"
import { effectFor, implement } from "@get-modular/effect"
import { Cause, Context, Deferred, Effect, Exit } from "effect"
import { GrantsContract, InstallationSessionContract } from "../../../src/features/root-lifetime/composition/root-lifetime.contracts.ts"
import type { RootLifetimePorts } from "../../../src/features/root-lifetime/composition/root-lifetime.contracts.ts"
import { rootLifetimeModule } from "../../../src/features/root-lifetime/composition/root-lifetime.module.ts"
import { rootLifetimeGroup } from "../../../src/features/root-lifetime/composition/root-lifetime.group.ts"
import type { RootLifetime } from "../../../src/features/root-lifetime/contracts/lifetime.ts"
import type { Grants } from "../../../src/features/grants/contracts/grants.ts"

const owner = { authority: "extension-foundation", path: ["host"] }
class Roots extends Context.Service<Roots, { readonly lifetime: RootLifetime }>()("test/root-lifetime") {}

test("native Effect constructs the real owner, retires after settlement and closes admission", async () => {
  const retired = Deferred.makeUnsafe<void>()
  const unused = () => Effect.die("unused neighbor")
  const grants: Grants = {
    of: unused, add: unused, use: unused, revoke: unused, trust: unused, removeAll: unused,
    moveObject: unused, retireClaim: unused, recoverClaims: unused, changes: unused, revocation: () => 0, authority: () => Object.assign(() => true, { use: () => Effect.succeed(true) }),
    retireRoot: () => Effect.asVoid(Deferred.succeed(retired, undefined)), recoverRoots: () => Effect.void,
  }
  const grantProvider = implement<RootLifetimePorts>()(declareModule({
    moduleId: "extension-foundation/test/grants", implementationId: "extension-foundation/test/grants/default",
    owner, provides: [GrantsContract.provide()], slots: [],
  }), () => Effect.succeed({ instance: grants, capabilities: { "extension-foundation/host/grants": grants } }))
  const session = { exclusiveOwner: Effect.succeed("exclusive-test-profile") }
  const sessionProvider = implement<RootLifetimePorts>()(declareModule({
    moduleId: "extension-foundation/test/session", implementationId: "extension-foundation/test/session/default",
    owner, provides: [InstallationSessionContract.provide()], slots: [],
  }), () => Effect.succeed({ instance: session, capabilities: { "extension-foundation/host/installation-session": session } }))
  const prepared = await effectFor<RootLifetimePorts>().prepare({
    profileId: "extension-foundation/test/root-lifetime", modules: [grantProvider, sessionProvider, rootLifetimeGroup],
    roots: { lifetime: rootLifetimeModule },
  })
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  const port = await Effect.runPromise(Effect.scoped(Effect.flatMap(Roots, ({ lifetime }) => Effect.gen(function* () {
    yield* lifetime.restored("area", true)
    const root = yield* lifetime.open("area", "root")
    const child = root.retain()
    root.release()
    assert.equal(lifetime.snapshot().complete, false)
    child.release()
    yield* lifetime.awaitRetirements
    yield* Deferred.await(retired)
    assert.equal(lifetime.snapshot().settled, true)
    return lifetime
  })).pipe(Effect.provide(prepared.prepared.layer(Roots)))))
  const closed = await Effect.runPromiseExit(port.open("area", "after-close"))
  assert.ok(Exit.isFailure(closed))
  if (Exit.isFailure(closed)) {
    const failure = Cause.squash(closed.cause)
    assert.ok(typeof failure === "object" && failure !== null && "code" in failure)
    assert.equal(failure.code, "root-lifetime.closed")
  }
})
