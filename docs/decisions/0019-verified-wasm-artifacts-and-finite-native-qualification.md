---
id: ADR-0019
type: adr
status: accepted
owner: architecture
approved_by: implementing-agent-under-owner-assignment
accepted_at: 2026-12-12
summary: Adds a distinct private Wasm artifact capture and qualifies its exact bytes through an established finite native executor.
related:
  - ADR-0006
  - ADR-0011
  - ADR-0016
  - OD-003
---

# ADR-0019: Verified Wasm artifacts and finite native qualification

## Context

The owner assigned the remaining private plugin foundation on 2026-12-12,
including useful bounded execution through an established runtime. The
implementing agent selects this finite profile under that assignment. This is
not a separate owner vote for a production runtime, public SPI or new package.

The admitted Node artifact package verifies a self-contained ESM executable.
Its inert asset API deliberately does not admit Wasm execution. Separately,
the TEST native Extism/Wasmtime profile qualifies finite execution controls.
R3 must join signed captured executable bytes to that actual executor without
relabeling data assets, writing another process supervisor or embedding the
example operation in production EF. This extends only ADR-0016's executable
profile clause. Existing package ownership, the ESM API and accepted ADR bytes
remain unchanged.

## Decision

### Distinct captured capability

Keep one `extension.node-artifact` owner. Add a separate verifier/facts/capture
capability for OCI artifact type
`application/vnd.extension-foundation.wasm-bundle.v1` and executable profile
`wasm-module-v1`. Reuse established ORAS, Cosign, immutable descriptors, protected
staging and captured-byte cleanup. The signed target is `wasm32/extism-v1`;
selected contract, exact revision, loader, publisher and Host scope are matched
before returning captured content. The current transport/native tool profile
remains Linux x64.

This closure contains exactly one `.wasm` module layer with media type
`application/wasm`, at most 65,536 bytes, and the existing empty OCI config.
The distinct capture returns detached module bytes and immutable identity facts.
It has no JavaScript evaluation operation, caller loader callback, implicit
native launch or execution authority. It does not admit Wasm hidden as an inert
ESM asset. ABI compatibility and current effect authority belong to the consuming
Host/executor; signature validity alone establishes neither.

### One finite native qualification profile

The private TEST consumer uses existing pinned Extism 1.42.0, Wasmtime 50.0.4 and
Rust 1.97.0 on `x86_64-unknown-linux-gnu`. Its `extism-u32-sum-v1` operation passes
two `u32LE` values as exactly eight input bytes and returns exactly eight bytes
encoding their `u64LE` sum. The maximum result is 8,589,934,590. The only guest
export is a defined `sum_u32_v1: () -> i32`; zero denotes success. A nonzero
status is a refusal, never a returned value.

The native invocation is
`ef-wasm-executor run <sha256:digest> <base64-module> <base64-input>` through the
existing `node-or-bun` runner. Check encoded lengths and canonical padded standard
Base64 before use. Module size is bounded at 65,536 bytes, transport input at
1,024 bytes and operation input at exactly eight. Compute the actual module
SHA-256 and compare it with the supplied expected digest before preflight. Pass
those same decoded bytes to validation and `Wasm::data`.
No module path is reopened and no URL is loaded. OCI digest and module digest
remain separate identities; argv contains no credentials.

Preflight uses pinned mature `wasmparser` validation plus a closed policy pass,
strictly before `PluginBuilder`, because construction may execute initializers.
Require a core version-1 module, MVP with floating-point features disabled, at most 16 function
types, 32 defined functions and 64 locals per function, with only i32/i64 types.
Exactly five function imports from `extism:host/env` are permitted, once each:
`input_length: () -> i64`, `input_load_u64: (i64) -> i64`,
`alloc: (i64) -> i64`, `store_u64: (i64, i64) -> ()` and
`output_set: (i64, i64) -> ()`. No start section, memory, tables, globals,
elements, data, tags, extra exports or re-exported entry is admitted. A bounded
name custom section is inert. `_initialize`, `__wasm_call_ctors`, `hs_init` and
`_start` refuse before construction. Do not implement a custom binary parser.

Retain the existing bounded Wasmtime pool and stack, one-MiB per-memory budget,
separate initialization/call fuel and five-second deadline. Disable WASI,
network hosts, filesystem paths, variables and cache. Set debug options
explicitly to disable profiling/core/memory dumps and debug info regardless of
ambient environment. No custom Host function or Host context is supplied.
Use ordinary `Plugin::call`, which checks return status, and inspect a borrowed
output slice before copying. Drop the plugin before printing the final result.

The protocol is one bounded JSON line carrying schema/profile, a returned sum
or a finite phase/reason refusal. Handled refusals exit zero; infrastructure
failure uses nonzero exit and fixed short diagnostics, never raw module/input
or upstream error chains. The existing runner observes actual process exit;
a JSON claim does not establish termination. Host authority is checked before
launch and at the protected receiver after compute, including revocation while
native work was outstanding.

### Evidence and delivery

A finite checked-in WAT corpus is compiled by the pinned mature `wat` crate;
there is no arbitrary WAT execution API or manual binary encoder. Include useful
sum vectors, finite fuel exhaustion, wrong import/export/signature, forbidden
initialization, malformed binary, nonzero status and wrong output. Initializer
specimens trap if incorrectly allowed to construct, distinguishing a real
preflight refusal. Native tests retain the original nine sandbox witnesses and
add exact ABI/output/debug controls. Native execution owns its fuel outcome.

A focused installed-artifact campaign signs actual corpus modules, verifies
actual package archives, passes captured bytes to the native binary, records
useful typed outputs, refusals, current receiver checks and observed child exit,
and confirms a later normal child succeeds after exhaustion. The same
node-artifact archive and native binary are exercised on Node 26 and 24 in the
mandatory package producer before its artifact proof. Bind the native sources,
corpus, Cargo lock/toolchain, consumer and workflow into the closed proof input.
Keep ordinary ESM/Electron qualification and all existing gates intact.

## Consequences

- Signature/closure verification has an explicit Wasm capture boundary while
  execution and authority keep their existing owners.
- Production EF gains no Extism dependency, sum operation, generic executor,
  loader registry, lifecycle store or process wrapper.
- Native evidence covers the exact finite Linux profile. It makes no broad
  JavaScript hostile-code containment, production Host or public ABI claim.
- The new source and native consumer must pass fresh package admission and
  protected delivery before the private readiness claim is complete.

## Rejected alternatives

- Rename Wasm to an inert data suffix and execute it: circumvents the admitted
  artifact profile instead of defining the executable boundary.
- Inspect exports only after native construction: misses build-time execution.
- Use an unrestricted evaluator or new supervisor: duplicates established
  mechanisms and expands the authority/resource surface without need.
- Embed the example ABI in the EF package or add another package: confuses a
  consuming owner's contract with reusable artifact verification.
