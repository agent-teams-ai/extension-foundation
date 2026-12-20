/** The first profile is trusted, finite Node code, not a hostile-code sandbox. */
export type Sha256 = `sha256:${string}`;

export interface NativeExecutable {
  /** Caller-protected executable location; concurrent host replacement is unsupported. */
  readonly path: string;
  /** SHA-256 of the executable itself, verified against the selected release. */
  readonly digest: Sha256;
}

export interface NodeArtifactTools {
  readonly oras: NativeExecutable;
  readonly cosign: NativeExecutable;
}

export interface NodeArtifactOptions {
  readonly tools: NodeArtifactTools;
  /** Existing caller-owned directory. Each attempt owns a private child. */
  readonly stagingRoot: string;
  readonly commandTimeoutMs?: number;
}

export interface ArtifactRequest {
  /** Registry/repository only: no scheme, credentials, tag, digest or query. */
  readonly repository: string;
  readonly digest: Sha256;
  readonly transport: "https" | "loopback-http";
  readonly registryConfig?: string;
  /** A detached Sigstore bundle signing the exact OCI manifest bytes. */
  readonly signatureBundle: Uint8Array;
  readonly trustedPublisher: {
    readonly id: string;
    readonly publicKeyPem: string;
    /** SHA-256 of canonical DER SubjectPublicKeyInfo, not PEM formatting. */
    readonly keyDigest: Sha256;
  };
  readonly expected: {
    readonly target: string;
    readonly scope: string;
    readonly contract: string;
    readonly revision: number;
    readonly loader: string;
  };
}

export interface ArtifactFile {
  readonly path: string;
  readonly digest: Sha256;
  readonly size: number;
  readonly kind: "module" | "asset";
}

/** Captured publisher/closure facts are distinct from current execution authority. */
export interface ArtifactIdentityFacts {
  readonly repository: string;
  readonly digest: Sha256;
  readonly publisher: string;
  readonly publisherKeyDigest: Sha256;
  readonly target: string;
  readonly scope: string;
  readonly contract: string;
  readonly revision: number;
  readonly loader: string;
  readonly entry: string;
  readonly files: readonly ArtifactFile[];
  readonly signatureProfile: "cosign-direct-key";
}

export interface VerifiedArtifactFacts extends ArtifactIdentityFacts {
  readonly executableProfile: "self-contained-esm-v1";
}

/** The Host explicitly selects the broader inert-asset closure; executable admission stays separate. */
export interface WasmArtifactOptions extends NodeArtifactOptions {
  readonly captureProfile?: "wasm-module-v1" | "wasm-module-assets-v1";
}

export interface VerifiedWasmArtifactFacts extends ArtifactIdentityFacts {
  readonly executableProfile: "wasm-module-v1";
  readonly captureProfile: "wasm-module-v1" | "wasm-module-assets-v1";
}

/** The consumer owns the known export contract and current admission decision. */
export interface ArtifactBinding<Value> {
  readonly contract: string;
  readonly revision: number;
  readonly loader: string;
  /** Receiver-free synchronous admission at evaluation request, not a permanent effect grant. */
  readonly authorize: (this: void, facts: VerifiedArtifactFacts) => boolean;
  /** Receiver-free export validation; closures and explicitly bound methods retain their own state. */
  readonly validate: (this: void, exports: unknown) => exports is Value;
}

export interface EvaluatedArtifact<Value> {
  readonly value: Value;
  /** A fresh evaluation identity; distinct from artifact or runtime generation. */
  readonly evaluationId: string;
  readonly facts: VerifiedArtifactFacts;
}

/** Detached caller-owned bytes. Mutating or transferring them cannot change the verifier's capture. */
export interface ArtifactContentFile {
  readonly path: string;
  readonly bytes: Uint8Array;
}

/** Inert content in manifest order. Its facts are not current authority or a receiver's trust route. */
export interface CapturedArtifactContent {
  readonly facts: VerifiedArtifactFacts;
  readonly files: readonly ArtifactContentFile[];
}

export interface VerifiedNodeArtifact {
  readonly facts: VerifiedArtifactFacts;
  /** Copies the complete captured closure without evaluation, refetching or exposing staging paths. */
  readonly copyContent: () => CapturedArtifactContent;
  /** Returns a copy. Assets are inert bytes, never executable module requests. */
  readonly readAsset: (path: string) => Uint8Array;
  /** Evaluates captured bytes, never reopens a staging path. No unload claim. */
  readonly evaluate: <Value>(binding: ArtifactBinding<Value>) => Promise<EvaluatedArtifact<Value>>;
}

export interface NodeArtifactVerifier {
  readonly verify: (request: ArtifactRequest) => Promise<VerifiedNodeArtifact>;
}

/** One captured module, without an evaluator or a native execution grant. */
export interface VerifiedWasmArtifact {
  readonly facts: VerifiedWasmArtifactFacts;
  /** Detached bytes; the consuming executor owns ABI validation and execution. */
  readonly copyModule: () => Uint8Array;
  /** Returns detached inert captured bytes; never reopens a staging path or grants execution. */
  readonly readAsset: (path: string) => Uint8Array;
}

export interface WasmArtifactVerifier {
  readonly verify: (request: ArtifactRequest) => Promise<VerifiedWasmArtifact>;
}

export type ArtifactErrorCode =
  | "artifact.input" | "artifact.tool" | "artifact.transport" | "artifact.signature"
  | "artifact.manifest" | "artifact.identity" | "artifact.closure" | "artifact.staging"
  | "artifact.cleanup" | "artifact.binding" | "artifact.denied" | "artifact.exports";

export class ArtifactError extends Error {
  readonly code: ArtifactErrorCode;

  constructor(code: ArtifactErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ArtifactError";
    this.code = code;
  }
}

/** Bounded observations, without command text, paths, environment or captured output. */
export interface ArtifactNativeCommandFacts {
  /** Actual process exit status, never a negative spawn errno. */
  readonly exitCode: number | null;
  /** Actual observed Linux signal name; unrecognized names become unknown. */
  readonly signal:
    | "SIGHUP" | "SIGINT" | "SIGQUIT" | "SIGILL" | "SIGTRAP" | "SIGABRT" | "SIGIOT" | "SIGBUS" | "SIGFPE"
    | "SIGKILL" | "SIGUSR1" | "SIGSEGV" | "SIGUSR2" | "SIGPIPE" | "SIGALRM" | "SIGTERM" | "SIGSTKFLT"
    | "SIGCHLD" | "SIGCONT" | "SIGSTOP" | "SIGTSTP" | "SIGTTIN" | "SIGTTOU" | "SIGURG" | "SIGXCPU"
    | "SIGXFSZ" | "SIGVTALRM" | "SIGPROF" | "SIGWINCH" | "SIGIO" | "SIGPOLL" | "SIGPWR" | "SIGSYS" | "SIGUNUSED"
    | "unknown" | null;
  /** Allowlisted launch failure; null once a child has actually spawned. */
  readonly spawnCode: "ENOENT" | "EACCES" | "EPERM" | "EAGAIN" | "ENOMEM" | "EMFILE" | "ENFILE" | "E2BIG" | "ENOEXEC" | "unknown" | null;
  /** The owner's deadline fired before command capture settled; not a cause-of-death claim. */
  readonly deadlineExceeded: boolean;
  /** The native runtime explicitly reported its output capture limit. */
  readonly outputLimitExceeded: boolean;
  /** An error was observed while delivering the captured input. */
  readonly stdinFailed: boolean;
  /** A termination signal was successfully sent; actual exit is observed separately. */
  readonly terminationSignalSent: boolean;
}

/** Existing artifact phase codes remain intact; native diagnostics never carry a raw cause. */
export class ArtifactNativeCommandError extends ArtifactError {
  readonly facts: ArtifactNativeCommandFacts;

  constructor(code: "artifact.tool" | "artifact.transport" | "artifact.signature", facts: ArtifactNativeCommandFacts) {
    super(code, "Native artifact command did not complete successfully");
    this.name = "ArtifactNativeCommandError";
    this.facts = Object.freeze({
      exitCode: facts.exitCode, signal: facts.signal, spawnCode: facts.spawnCode,
      deadlineExceeded: facts.deadlineExceeded, outputLimitExceeded: facts.outputLimitExceeded,
      stdinFailed: facts.stdinFailed, terminationSignalSent: facts.terminationSignalSent,
    });
  }
}

/** Failed cleanup leaves an explicit caller-owned recovery location. */
export class ArtifactCleanupError extends ArtifactError {
  readonly stagingDirectory: string;
  readonly verificationError: unknown;

  constructor(directory: string, cleanupError: unknown, verificationError: unknown) {
    super("artifact.cleanup", "Artifact staging cleanup did not complete", { cause: cleanupError });
    this.stagingDirectory = directory;
    this.verificationError = verificationError;
  }
}
