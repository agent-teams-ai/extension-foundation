# Isolated title-rule TEST profile

This standalone, unpublished fixture owns one bounded native title ABI and its
finite conformance campaign. It provides no production runtime, public SPI,
publisher admission, product permissions or tenant scheduler. Its title ABI is separate from
the existing [sum profile](../extism-native-profile/README.md) and ADR-0019.

The mechanism remains Extism/Wasmtime. The existing native fixture owns the
shared resource builder and closed Wasm preflight policy; this crate imports
those exact sources by explicit Rust paths. Each profile supplies its own entry
name. Both bound signature parameters to 64, results to one, and parameters plus
declared locals to 64 per function. This internal fixture helper adds no crate
or public SPI. The canonical [TEST adapter](../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.ts)
owns Docker invocation and cleanup integration. The caller owns its durable
cleanup journal and existing LMU debt. No second supervisor, registry or active
generation authority is added here.

## Run the focused check

On the qualified Linux x64 TEST runner, after the repository's frozen install
and `pnpm tooling:qualified:check`:

```sh
pnpm qualification:title-runtime:check
```

The entry is `node tests/qualification/title-runtime.ts`; the repository owner
wires that command and selects this heavy profile only when its inputs change.
It uses the existing node-or-bun-backed finite runner. Node runs the Host;
untrusted guest bytes never become a JavaScript import.

Docker access is explicit. Set `EF_TITLE_DOCKER_USE_SUDO=1` to use
`sudo -n /usr/bin/docker`; no account/group change is made. `EF_TITLE_DOCKER`
may select an absolute Docker executable. `EF_TITLE_RUNTIME_ROOT` may select a
fresh absolute TEST output directory; otherwise a new TEST temp directory is
created. The output directory and source-bound image are retained for review,
while the campaign closes all its own containers, sockets and guest scopes.
It never prunes images, volumes or another job's resources.

The default command captures the exact native inputs once, stages only those
bytes, builds a pinned image and records its immutable image ID. Trusted native
Cargo preparation uses host networking and concurrency2. Author compilation
and native execution always use network none. `EF_TITLE_RUNTIME_IMAGE` may reuse
an exact reviewed local image ID only when its recorded native-source label
matches the current closed source digest. A mutable tag is never the runtime
identity. A failed or uncertain build must be reconciled from its retained
attempt record before a fresh attempt.

### Reconcile a failed or uncertain native build manually

The focused command has no build-resume operation. Keep the original output
root unchanged: its exclusive creation deliberately rejects running into an
existing root. Use the same Docker endpoint, executable and sudo choice as the
original attempt for these read-only checks (prefix Docker with `sudo -n` when
that was the qualified choice):

```sh
failedRoot=/absolute/path/to/the/retained/root
cat "$failedRoot/evidence/build-attempt.json"
/usr/bin/docker buildx history ls --no-trunc --format json
buildRef=the-exact-owned-build-record
/usr/bin/docker buildx history inspect "$buildRef" --format json
```

Match that record to the retained root's `context` directory, Dockerfile and
the generated tag in `build-attempt.json`, using the retained build output when
available. Do not select another job's record. Require a terminal build status
and completion time; a running issuer/build or an ambiguous/missing record
remains unresolved. Do not start another build, stop another job, prune Docker
storage or infer failure merely from a disconnected CLI. If this builder cannot
provide the matching terminal record, keep the attempt unresolved for its owner.

For a terminal record, inspect only the exact retained tag:

```sh
tag=the-exact-tag-from-build-attempt.json
/usr/bin/docker image inspect "$tag" --format '{{.Id}} {{index .Config.Labels "agent-teams.title-native-source"}}'
```

A usable result must have an immutable image ID and the source label equal to
the attempt's `sourceDigest`. Record that ID and the terminal build observation
alongside the original evidence without overwriting it. Reuse that result by
running the complete qualification in a new, nonexistent sibling root:

```sh
imageId=sha256:the-exact-inspected-image-id
freshRoot="${failedRoot}-reconciled-$(date +%s)"
EF_TITLE_RUNTIME_IMAGE="$imageId" EF_TITLE_RUNTIME_ROOT="$freshRoot" pnpm qualification:title-runtime:check
```

The command checks the image label against the current source closure again;
it never pulls or accepts a mutable tag as runtime identity. This reruns the
campaign, not an unfinished phase inside the failed root. If the terminal build
failed and the exact tag is absent on a healthy daemon, retain that failed/no
result observation before using a new root without `EF_TITLE_RUNTIME_IMAGE`.
Transport failure, a mismatched label or an uncertain build is not permission to
retry. Preserve the original failed root and any caller cleanup obligations.

## Author contract

Profile `extism-title-rule-test-v1`; module target `wasm32/extism-v1`.
The author language is WAT compiled by exact `wat1.264.0`, not TypeScript-to-Wasm.
The public [harmless starter](../../tests/fixtures/packaged-artifact/title-author-starter.wat)
returns fits for every valid input; an independent author supplies the policy.
The [three semantic guests](../../tests/fixtures/packaged-artifact/title-rule-wasm-source.ts)
have one separate authority. This native fixture contains no copy of their
Review/heading/BUG-rule algorithms.

Input is264B: u64LE UTF8 byte length<=256 followed by256 zero-padded bytes.
Output is exactly8B: u64LE0 means fits and1 means remark. A nonzero exported
function status or runtime refusal is an execution error, never a verdict.
The only export is a defined `title_check_v1: () -> i32`.

Exactly these five functions from `extism:host/env` are required, once each:

| Import | Signature |
| --- | --- |
| input_length | () -> i64 |
| input_load_u64 | (i64) -> i64 |
| alloc | (i64) -> i64 |
| store_u64 | (i64,i64) -> () |
| output_set | (i64,i64) -> () |

Mature wasmparser validation precedes native construction. The profile admits
MVP integer operations with bounded functions/types/locals, one inert bounded
name section, and no guest memory, tables, globals, data, start section or
known initializer exports. It requires a new profile to change those bounds;
it cannot relax the old sum ABI. WAT function imports are opaque declarations,
not dependency fetching. Unsupported `(include ...)` source is refused at the
actual compiler frontdoor; no dependency-download API exists.

## Separate compiler and executor limits

Rust1.97.0, Extism1.42.0, Wasmtime50.0.4 and the complete Cargo.lock are pinned.
The Docker base is an exact official Rust image digest, not a moving tag.
The compiler accepts at most4096 source bytes and65536 output module bytes.
The executor accepts bounded UTF8 title input and emits only typed verdicts or
finite coded refusals. It drops the plugin before serializing its reply.

Both user phases receive fresh nonroot containers with readonly input-file
mounts, readonly root, no network, no host home/socket/credential mounts,
cap-dropALL, no-new-privileges,128MiB charged cgroup memory, zero swap,1 CPU,
16PIDs,3 CPU seconds, core0, nofile64,1MiB noexec/nosuid tmpfs and5s GNU timeout.
The shared native builder independently supplies1MiB per-memory pool capacity,
64KiB guest stack,5,000,000 initialization/call fuel and a5s native backup
limit, with WASI/custom Host functions/paths/network/variables/cache/debug
outputs disabled. Cgroup charged memory is not a total process RSS metric.

## Measured and rejecting evidence

The normal command compiles the actual three role guests and public starter,
checks KIT strings, title/source/module boundaries, output-contract refusal,
unsupported import, actual native fuel exhaustion, actual compiler/executor
wall-clock stops, OS memory exhaustion, and a fresh useful next request.
It checks an own synthetic Host file/env marker cannot enter the compiler
container and a real loopback HTTP canary sees a Host positive but zero
compiler requests. No real secret, user document, exploit or escape specimen
is used.

Physical cancellation observes kill, native exit137, stopped state and removal
before a cancelled outcome. A separate bounded cleanup fault leaves an actual
own container alive with its durable caller obligation. A fresh context reloads
that record and reconciles exact image/name/label/derived scratch identity,
without creating, starting or retrying the original business operation. The
caller journal settles only after actual resource absence and scratch cleanup.
This is process-context recovery, not a power-loss or whole-OS reboot claim.
Existing LMU tests own hanging/dangling/nonretryable operation aggregation;
this profile never hangs or restarts a shared Docker daemon.

`receipt.json` binds native source bytes, image ID, adapter digest, guest-source
and compiled-module digests, bounded raw case observations and closure facts.
Historical PROBE/RUN archives are research evidence, not the maintained source
or a substitute for a fresh changed-image run. Publisher signatures, artifact
selection, Host grant checks, generation affinity, private result delivery and
per-user/workspace quotas remain with their existing EF/GM/LMU/Host owners.

Fixed raw-container specimens measure OS limits and compiler frontdoor refusal,
using commands intentionally unavailable through the canonical adapter. They
share its finite command port, cleanup obligations and reconciliation. Adapter
compile/execute, physical cancellation and cleanup-debt recovery run separately
in the same campaign; raw specimens do not stand in for those checks.
