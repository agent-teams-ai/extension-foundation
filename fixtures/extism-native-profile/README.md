# Native Extism profile qualification

This is a standalone TEST/research fixture. It supplies no production runtime,
plugin SDK, supervisor or package admission. The selected Linux x64 profile
passed all nine hosted tests on 2026-12-11 with the exact source and committed
lockfile recorded below. The result applies to this bounded TEST profile.
The owning runtime choice remains in
[OD-003](../../docs/open-decisions/OD-003-module-runtime-and-public-spi-choices.md).

## Exact dependency candidate

| Input | Selection |
| --- | --- |
| Rust toolchain | 1.97.0, matching Wasmtime's declared minimum |
| Extism Rust SDK | 1.42.0, exact dev dependency; default features disabled |
| Wasmtime | 50.0.4, exact dev dependency; official pooling allocator |
| Extism crate checksum | 2b9835d92ebbd29a1314b1281aec48bfaec1b8a8ffac6cb0398ff3a7421c8e3a |
| Wasmtime crate checksum | 3734a35a03318ab6d39220039e5cc754de6322241efa34247ce23034298e41e7 |

The checksums and non-yanked status were observed in the official crates.io
index on 2026-12-11. They are registry metadata, not a substitute for Cargo's
actual download verification or the resulting complete Cargo.lock.
The Extism source release is commit
`1a5bde176874640d111e4047baa8087438a1917e`.
Cargo generated the committed transitive lockfile on the isolated hosted runner.
Qualification runs the exact committed source with that lockfile; successful
dependency resolution alone is not execution evidence.

## Selected resource and authority profile

The fixture uses only public Extism and Wasmtime APIs. Extism owns compilation,
linking, execution, initialization fuel, call fuel and plugin resources.
Wasmtime's existing pooling allocator owns the selected memory and table limits.

| Surface | Selected restriction |
| --- | --- |
| Guest source | One fixed WAT specimen per plugin, at most 4 KiB |
| Input | At most 1 KiB |
| WASI | Disabled; no path grants |
| Host functions | One explicit receiver; current authority checked at every effect |
| Receiver storage | At most 16 integer observations |
| HTTP | Compiled out through Extism features; all hosts also denied |
| File/HTTP module registration | Compiled out; fixture supplies in-memory source only |
| Extism variables | Disabled |
| Linear-memory/GC pool | Four memory slots, each at most 1 MiB |
| Memories per guest module | At most one |
| GC heaps | At most one, sharing the bounded memory pool |
| Tables | At most two pool slots; one per module; 16 elements per table |
| Core instances | At most four; 64 KiB of instance metadata each |
| Guest stack | 64 KiB configured |
| Initialization/call fuel | Independent budgets; 5,000,000 positive and 10,000 refusal controls |
| Native call deadline | Five seconds configured as a backup |

Memory and GC reservations use the same fixed capacity, guard size and
non-relocating settings, as required by the upstream pool. The separate Extism
`max_pages=32` setting does not replace those pool limits. The pool is the owner
of the smaller absolute per-memory limit, table count/size and GC capacity.

The 1 MiB capacity includes Extism's own initial kernel memory. An earlier
256 KiB trial failed before the useful controls could execute, as recorded in
[the initial native job](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48834857504/job/150161766402).
The final linear-growth, initial-size and GC specimens exceed the selected
capacity; their positive controls and resource refusals passed in the run below.

The tests do not promise a total process RSS ceiling. Compiler/native code,
allocator overhead, operating-system containment and arbitrary Host callbacks
are outside this fixture. Guest-stack limits and the wall-clock deadline are
configured, but their exhaustion is not independently exercised here. Actual
execution stop is observed through native fuel exhaustion and a subsequent
useful call; there is no Promise-only timeout or custom supervisor.

## Executable evidence

The suite contains nine mandatory tests, with no ignored or conditional tests:

1. Useful arithmetic reaches the real receiver; current revocation refuses the
   next effect without changing received state.
2. Correctly shaped filesystem/process WASI imports and an absent privileged
   IPC capability fail admission before invocation.
3. A positive TCP control proves the loopback receiver is reachable; the
   disabled native HTTP function fails before a new connection reaches it.
4. A finite initialization workload completes with its positive budget, enters
   under a smaller budget, and stops before its next effect. Extism links this
   reactor at build time and instantiates it again for the first call. The
   positive oracle checks both exact initialization sequences separately;
   it does not assume initialization happens only once.
5. A finite exported workload stops on its separate call fuel budget; a later
   ping succeeds on the same native plugin.
6. A small guest memory growth succeeds. A bounded larger growth is refused
   despite the guest omitting its own maximum.
7. The same positive/refusal check applies to a table without a guest maximum.
8. A small GC allocation succeeds; a bounded 2 MiB request exceeds the
   configured pool and cannot reach its following effect.
9. Initial memory/table sizes and multiple guest memories/tables must satisfy
   the pool's admission limits.

All specimens are small and finite. There are no exploits, unbounded loops,
memory-pressure attacks, real product adapters or GM/LMU changes.

## Recorded hosted result

The [native qualification job](https://github.com/agent-teams-ai/extension-foundation/actions/runs/48838900237/job/150173581158)
completed successfully on 2026-12-11. It compiled the locked dependencies and
executed all nine tests: 9 passed, 0 failed, 0 ignored and 0 filtered out.

| Evidence input | Observed value |
| --- | --- |
| Source revision | `7b00f34bc945dd1d712ef05ce0d269f96e4d6478` |
| Native source Git blob | `bb8b58b8493521d082e99581dcb8e019a673f481` |
| Cargo.lock Git blob | `0a823feac33926ff91f3cec25beff23aaf61d2bc` |
| Compiler and target | Rust 1.97.0; `x86_64-unknown-linux-gnu` |
| Locked native dependencies | Extism 1.42.0; Wasmtime 50.0.4 |
| Execution | `cargo +1.97.0 test --locked`; all nine mandatory tests |
| Retained observation artifact | `plugin-native-observations`, ID `16552341591` |

This proof includes the useful receiver operation, denied effects, separate
initialization/call fuel, actual execution stop, and the selected linear-memory,
table and GC bounds. It does not expand the resource or adoption claims above.

## Running and accepting the candidate

From this directory, use the pinned toolchain and committed lockfile:

```sh
cargo test --locked -- --nocapture --test-threads=1
```

When invoking from the repository root, select `cargo +1.97.0` explicitly and
pass `--manifest-path fixtures/extism-native-profile/Cargo.toml`.
Regenerate Cargo.lock only during explicit dependency maintenance, preserving
the reviewed exact dependency pins. Requalify the resulting source and lock with
`--locked`. Record the compiler version, complete dependency tree,
source revision, selected OS/architecture and all nine actual test results.
Unexpected compilation errors or resource behavior are qualification failures;
the declared profile must not be broadened on the basis of source inspection.

## Primary mechanism evidence

- [Extism public builder and fuel options](https://github.com/extism/extism/blob/1a5bde176874640d111e4047baa8087438a1917e/runtime/src/plugin_builder.rs)
- [Extism initialization and call implementation](https://github.com/extism/extism/blob/1a5bde176874640d111e4047baa8087438a1917e/runtime/src/plugin.rs)
- [Native manifest memory limiter](https://github.com/extism/extism/blob/1a5bde176874640d111e4047baa8087438a1917e/runtime/src/current_plugin.rs)
- [Wasmtime 50.0.4 pool and configuration API](https://github.com/bytecodealliance/wasmtime/blob/v50.0.4/crates/wasmtime/src/config.rs)
- [Wasmtime GC pool shares the memory pool](https://github.com/bytecodealliance/wasmtime/blob/v50.0.4/crates/wasmtime/src/runtime/vm/instance/allocator/pooling/gc_heap_pool.rs)

This candidate differs from the JS SDK 2.0.0-rc13 experiment: its native pool
addresses linear memory, tables and GC together. It also differs from Extism CLI
1.6.3, whose call command uses Go SDK 1.6.1 and wazero 1.8.1. Neither those JS
budgets nor the CLI's memory flag proves this native pool profile.
