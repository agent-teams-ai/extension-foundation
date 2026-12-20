# Verified Node artifacts

<!-- cspell:words opencontainers -->

`@extension-foundation/node-artifact` verifies an immutable OCI artifact and
evaluates its captured JavaScript bundle through a Host-owned typed binding.
A separate Wasm verifier returns one inert captured executable to an explicit
consumer-owned native executor.
It is a provisional `0.x` package on npm
(`npm install --save-exact @extension-foundation/node-artifact`) under
[ADR-0020](../../docs/decisions/0020-public-npm-releases-of-the-five-ordinary-libraries.md);
see the [package releases guide](../../docs/architecture/package-releases.md) for updates and the verified compatible set. Package admission
and the initial profile belong to
[ADR-0016](../../docs/decisions/0016-provisional-contribution-and-verified-artifact-packages.md).
The [delivery plan](../../docs/architecture/plugin-delivery-plan.md) owns the
remaining installation and production Host work.

## Supported profile

The initial native adapter requires **Linux x64**. Its qualification uses
Node 24.22.3 and 26.12.1, ORAS 1.4.0, Cosign 3.1.6 and a disposable Distribution 3.1.2
registry on IPv4 loopback. Other operating systems and architectures fail at
verifier construction. Expanding that scope needs actual native qualification.
HTTPS is the production transport option; the local campaign does not establish
GHCR or Harbor integration. Separate real GHCR and Harbor campaigns qualified
their selected transport/authentication profiles in PR #87; the
[current delivery record](../../docs/architecture/plugin-delivery-plan.md#current-plugin-work-and-evidence)
keeps those results distinct from loopback, Desktop and native execution.

The artifact contains one self-contained ESM bundle and optional inert data
assets. `es-module-lexer` 3.0.5 rejects explicit static imports, re-exports,
dynamic imports, `import.meta`, a `then` export and escaped export names before
evaluation. The escaped-name restriction also closes alternate Unicode spellings
of `then`, which JavaScript treats as a namespace thenable. The module
lexer is not a JavaScript security sandbox or a complete syntax validator.
Native Node parsing still validates the module at evaluation.

This is a **trusted cooperative finite-code profile**. JavaScript still has
ambient process, global and dynamically constructed code capabilities. The
bundle convention and import inspection do not prove hostile-code containment.
There is no dependency graph loader, native addon profile or unloading promise.
Each evaluation receives a fresh identity; Node may retain its module cache
entry until the owning process exits. The Host owns attempt budgets and runtime
retirement.

## Ownership and useful guarantees

| Step | Package responsibility | Host responsibility |
| --- | --- | --- |
| Selection | Refuse a mutable tag, mismatched digest or unsupported target | Choose the repository, exact artifact digest and consumer scope |
| Provenance | Verify the captured manifest bytes with Cosign and the pinned public key | Choose the trusted publisher and protect native executable locations |
| Compatibility | Match exact target, scope, contract, revision and loader metadata | Own the export contract and its trusted type guard |
| Staging | Bound descriptors, check every fetched blob, reject path aliases and capture verified bytes | Supply an existing staging root and recover any reported cleanup debt |
| Evaluation | Request current authority, then import the captured bundle with a fresh identity | Decide current admission and construct the module within its owning runtime |
| Effects and replacement | Return verified facts and typed exports | Enforce grants at receivers; own invocation, cleanup, retirement and updates |

Cosign uses the explicitly selected direct-key profile. The public key identity
is SHA-256 of canonical DER SubjectPublicKeyInfo. This profile does not verify a
transparency log or establish a keyless Sigstore identity. A valid signature
does not grant authority, validate commercial entitlement or install an
extension. A disposable qualification key never stands in for a production
publisher's key.

The Host must protect configured ORAS/Cosign executables from concurrent
replacement. The adapter checks their selected executable digests and supported
versions before invocation; this is not a defense against a hostile process
with equivalent filesystem authority.

## Public root and typed binding

Import only the package root. Internal verifier, staging, native-process and
evaluation modules are absent from the package export map. Install a released
version from npm, or pack unreleased source with
`pnpm --dir packages/node-artifact pack` and install that actual archive.

The example contract below belongs to its hypothetical document Host. It is not
a global extension contract supplied by EF:

```ts
import {
  createNodeArtifactVerifier,
  type ArtifactRequest,
  type NodeArtifactTools,
  type VerifiedArtifactFacts,
} from "@extension-foundation/node-artifact";

interface DocumentExport {
  readonly publish: (title: string) => {
    readonly title: string;
    readonly slug: string;
  };
}

function isDocumentExport(value: unknown): value is DocumentExport {
  return value !== null && typeof value === "object"
    && "publish" in value && typeof value.publish === "function";
}

export async function prepareDocumentModule(
  tools: NodeArtifactTools,
  stagingRoot: string,
  request: ArtifactRequest,
  authorize: (facts: VerifiedArtifactFacts) => boolean,
) {
  const verifier = createNodeArtifactVerifier({ tools, stagingRoot });
  const artifact = await verifier.verify(request);
  return artifact.evaluate({
    contract: "document/export",
    revision: 3,
    loader: "document-export-v3",
    authorize,
    validate: isDocumentExport,
  });
}
```

`request` supplies the registry repository without a scheme/tag, a `sha256:`
manifest digest, `https` or the explicit `loopback-http` fixture transport, the
signature bundle bytes, trusted publisher/key identity, and exact expected
`target`, `scope`, `contract`, `revision` and `loader`. An optional absolute
`registryConfig` path gives ORAS its Host-owned authentication configuration;
credentials are never placed in CLI arguments or public diagnostic output.

The returned exports are inputs to the Host's known construction adapter. Put
them behind its invocation/lifetime boundary before exposing operations to other
modules. Do not preserve raw instances across replacement. GM owns composition;
Live Module Updates owns the complete update operation. Neither mechanism is
reimplemented here.

The synchronous `authorize` callback runs immediately before the evaluation
request. A later protected effect still needs current authority at its actual
receiver. Export validation runs **after trusted code evaluation**: rejection of
an export shape cannot undo top-level JavaScript effects. The Host's contract
must define acceptable initialization behavior.

## Captured-content successor candidate

**Implemented handoff; original design heading retained.** The I.2 follow-up in the
[LMU competitive implementation plan](https://github.com/agent-teams-ai/live-module-updates/blob/main/docs/plans/competitive-extension-implementation-plan.md)
introduced this inert handoff from the verifier, originally reconciled onto
[accepted EF #70 main](https://github.com/agent-teams-ai/extension-foundation/commit/e9f8871fe0505f2312a8c4e18a48e2035f0c700f).
Each changed source requires its own installed-package qualification and
source-bound admission; #70's original receipts do not qualify changed bytes
or a native provider.

`artifact.copyContent()` returns the existing frozen verified facts and a frozen
array of `{ path, bytes }` rows in manifest order. Every declared module or asset
appears once. Each `Uint8Array` is a fresh caller-owned copy, including the raw
module bytes captured before UTF-8 decoding. The carrier and rows are frozen;
the byte arrays deliberately remain mutable and transferable. Mutation or
transfer of those copies cannot change the original capability, a later copy,
`readAsset()` or `evaluate()`.

Copying performs no evaluation, registry access, signature verification or
staging acquisition, and exposes no filesystem path or evaluator callback.
The original verifier retains one bounded raw module in addition to its decoded
source. One copy is bounded by the existing 16-file / 8 MiB payload limit; the
Host owns cumulative copy admission and release.

The returned data is neither fresh authority nor an authenticated transport.
A recipient must receive expected facts through its selected trusted route,
check the exact closure and byte identities before use, and obtain current
receiver authority through its existing owner. This data handoff defines no
native wire protocol, keeper/init API, hostile-code isolation or physical
release proof.

The existing packed campaign includes strict installed-declaration checks,
actual buffer transfer, a useful Unicode invocation in a real Node child,
independent TEST-recipient corruption refusals and an emitted byte-alias control
with exact restoration. That ordinary child qualifies detached data transfer
only. Existing native custody, compiler, package-admission and complete
repository gates remain required. [PR #75](https://github.com/agent-teams-ai/extension-foundation/pull/75)
retains the original implementation and qualification record; current source
and delivery status follow the plan above. A passing data-transfer witness
does not establish native custody.

## Verified Wasm capture and native consumer

[ADR-0019](../../docs/decisions/0019-verified-wasm-artifacts-and-finite-native-qualification.md)
extends this existing package with `createWasmArtifactVerifier(options)`.
Its options and request retain the same protected ORAS/Cosign inputs, publisher
key pin, signature and immutable OCI identity. The signed target must be
`wasm32/extism-v1`; Host scope and exact contract/revision/loader are matched.
The transport/tool implementation remains Linux x64.

The distinct OCI type is
`application/vnd.extension-foundation.wasm-bundle.v1`. It contains exactly one
`.wasm` entry, `application/wasm` media, at most 65,536 module bytes and the
existing empty OCI config. Default `WasmArtifactOptions.captureProfile` is
`"wasm-module-v1"`; accompanying assets refuse in that profile. The explicit
`"wasm-module-assets-v1"` option admitted by
[ADR-0021](../../docs/decisions/0021-release-bound-point-compatibility-and-core-api-migration.md)
allows inert `application/octet-stream` assets within the existing 16-file,
4 MiB per-file and 8 MiB aggregate bounds, while preserving the single-module
65,536-byte bound. Executable asset suffixes and an ESM artifact type refuse in
both profiles. Unknown capture profiles refuse with `artifact.input` before I/O.
The returned `VerifiedWasmArtifact` exposes frozen `facts` with
`executableProfile: "wasm-module-v1"` and the selected `captureProfile`.
The handle provides `copyModule()` and `readAsset(path)`. Asset reads return detached captured inert
bytes after staging cleanup, never reopen a path or grant execution. Missing
asset paths, including the executable module path, refuse with `artifact.input`.
There is no capture close operation; caller mutation or transfer of a returned
array cannot alter the retained capture. Each module copy is detached
from the captured module. The corresponding module descriptor in `facts.files`
supplies its digest; this differs from the OCI manifest digest in `facts.digest`.
There is no `evaluate` operation, native launch or implicit grant on this
capability. Capture verifies the selected signed closure; the executor must
validate the actual binary and supported ABI before construction.

The mandatory private qualification consumer uses the existing finite
`node-or-bun` command runner and the pinned
[native Extism/Wasmtime fixture](../../fixtures/extism-native-profile/README.md).
Its owner-defined `extism-u32-sum-v1` contract passes two unsigned 32-bit integers
as eight little-endian bytes and receives an eight-byte unsigned 64-bit sum.
That example ABI is TEST code, not a new EF operation. The native executor
compares the supplied module digest against the exact decoded bytes, performs
closed ABI preflight before construction, applies finite pool/fuel/deadline
limits and exits after one call. Current authority is checked before launch and
again at the actual Host effect receiver after compute.

`pnpm qualification:wasm-packed:check` requires the installed native binary and
fixed corpus through `EF_WASM_EXECUTOR` and `EF_WASM_CORPUS_DIR`, in addition to
the existing native tools and retained package output directory. The package
producer runs it on Node 26 and Node 24 over identical package/binary inputs
before admitting the artifact proof. Useful typed output, incompatible binary,
initializer refusal, resource exhaustion, current receiver refusal and observed
process exit are distinct witnesses. The current delivery plan records which
candidate has completed them; a signature or returned JSON alone establishes
neither successful native execution nor physical termination.

## Artifact format

An OCI image manifest with schema version 2 uses artifact type
`application/vnd.extension-foundation.esm-bundle.v1`. Its configuration is the
OCI empty `{}` descriptor; any embedded descriptor data must be exactly those
bytes. The adapter also fetches and verifies that configuration by digest.

The signed manifest uses valid UTF-8 and the exact compact representation
obtained by `JSON.stringify(JSON.parse(source)) === source`. Duplicate keys,
alternate numeric/escape spellings and additional whitespace are refused. This
bounded ORAS profile restriction is not a claim of general JSON canonicalization
or JCS compliance; publishers must sign the same accepted wire bytes.

The required manifest annotations have prefix `dev.extension-foundation.`:
`target`, `scope`, `publisher`, `contract`, `revision`, `loader` and `entry`.
Revision is an exact positive integer serialized as a string. The initial target
is `node/linux/x64`. There is no inferred revision or package-version negotiation.

The `entry` points to one `.mjs` or `.js` layer with media type `text/javascript`.
Other layers have media type `application/octet-stream` and cannot use executable
`.js`, `.mjs`, `.cjs`, `.wasm` or `.node` suffixes. Every layer has an exact SHA-256,
byte length and `org.opencontainers.image.title` relative path. External
descriptor URLs, alternate embedded data, subjects, traversal, hidden path
components, duplicate/overlapping paths and symbolic-link aliases are refused.

Bounds are 256 KiB each for manifest and signature bundle, 16 layers, 4 MiB per
layer and 8 MiB total payload. Assets are retrieved through `readAsset(path)`,
which returns a detached byte copy. No staging path or caller-controlled loader
callback is exposed. Evaluation imports a data URL of the captured verified
source, so a later filesystem or registry substitution does not change it.

## Failure and resource semantics

`ArtifactError.code` distinguishes invalid input, unavailable or changed tools,
transport, signature, manifest, identity, closure, staging, binding, authority
and export failures. `ArtifactNativeCommandError` preserves the existing
`artifact.tool`, `artifact.transport` or `artifact.signature` phase code and
fixed message. Its frozen `facts` contain only the observed nonnegative exit
status, allowlisted Linux signal name, allowlisted launch-error code, and independent
deadline, output-limit, input-delivery and termination-signal flags. A launch
failure has no process exit status. A sent signal is not proof of termination;
the command settles only after the actual child `close` event.

These observations do not infer a root cause: more than one flag may be true,
and a deadline firing does not prove that it caused the exit. Public native
errors carry no executable path, arguments, environment, captured output or
raw native error cause. Command deadlines are bounded to 1–60,000 ms, with a
30,000 ms default. Failed input delivery, timeout and output overflow request
SIGKILL and await actual close before staging can be released.

This existing binary command owner is a specialized exception to the ordinary
`node-or-bun` runner: Cosign receives captured manifest bytes through stdin,
and OCI blobs must retain exact binary output. The selected `node-or-bun`
contract supplies no stdin and returns decoded text. Ordinary finite text
commands continue to use that shared runner; this package adds no general
process framework.

Native ESM parsing failures and exceptions thrown by trusted module code during
evaluation propagate unchanged. They are not necessarily `ArtifactError`
instances; the Host must handle its module's own initialization failures.

Each verification owns only a fresh private child of the supplied staging root.
The adapter removes it on success or failure, preserving unrelated Host files.
`ArtifactCleanupError` identifies a failed cleanup location and preserves the
original verification error separately. The Host must retain that recovery debt;
an unsuccessful cleanup is not reported as completed installation or retirement.
The verifier awaits all parallel preparation even if one native-tool check fails.

## Run the actual qualification

From the repository root, using its pinned Node and pnpm toolchain:

```sh
pnpm exec node tests/qualification/artifact/install-native-tools.ts /absolute/native-tools
EF_ARTIFACT_TOOLS_DIR=/absolute/native-tools pnpm qualification:artifact-packed:check
```

The [installer](../../tests/qualification/artifact/install-native-tools.ts) checks
official release archive and executable hashes from the
[pinned tool inventory](../../tests/qualification/artifact/native-tools.ts).
It refuses existing changed executables. Missing tools fail qualification;
the campaign has no skip or substitute-success path.

The [packed campaign](../../tests/qualification/artifact/packed.qualification.ts)
starts a real disposable OCI registry, pushes actual bundle/data blobs with ORAS,
signs exact manifest bytes with a disposable Cosign key, and installs the actual
package archive into an isolated external consumer. That consumer compiles
against installed declarations with strict TypeScript 7.0.2 or newer and executes
the complete verification-to-typed-export path. No checkout source alias or
provider TEST helper supplies its runtime API.

The same campaign also runs the
[independent author journey](../../tests/qualification/artifact/author-host.ts):
separate contract, admission and plugin-author archives are installed after
their producer sources are removed. The
[joined consumer](../../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts)
uses catalog, planner and artifact public roots before useful Host effects.
Start with the [authoring route](../README.md#authoring-and-qualification-route)
for prerequisite order and local archive installation.

Rejecting cases include wrong target, scope, publisher and ABI; altered signature,
key pin, manifest and executable bytes; forbidden module imports; incompatible
typed binding; refused/throwing authority; changed tools; and symlinked staging.
Independent witnesses distinguish refusal before evaluation from export refusal
after evaluation. The same captured bytes survive a deliberate post-verification
registry substitution. Separate attempts produce separate module namespaces.

Package unit tests check descriptor bounds and the public execution-profile
guard across the repository's Node/OS matrix. The explicit Linux campaign also
requires staging alias/tamper controls, cleanup-debt checks and native subprocess
termination tests. Those Node subprocess fixtures are deterministic custody
controls, not ORAS/Cosign qualification. They cannot be silently skipped by the
native campaign. Package admission authenticates its own source-bound workflow
proof separately.

The installed campaign also forces an unexpected signature refusal through its
existing assertion and child-process boundary. A bounded fixture record carries
only the public native phase and facts into the outer test report; the child
keeps its nonzero exit and the reporter rethrows the original failed result.
Captured stderr and other raw process content remain private. This diagnostic
control does not establish the cause of an earlier unexplained failure.

Primary mechanisms: [ORAS 1.4.0](https://github.com/oras-project/oras/releases/tag/v1.4.0),
[Cosign 3.1.6](https://github.com/sigstore/cosign/releases/tag/v3.1.6),
[Distribution 3.1.2](https://github.com/distribution/distribution/releases/tag/v3.1.2),
[es-module-lexer](https://github.com/guybedford/es-module-lexer),
and [Node ESM data imports](https://nodejs.org/api/esm.html#data-imports).
