/** Why a package is refused. The published error uses the same words. */
export type RefusalCode =
  | "not-found" | "offline" | "too-large" | "bad-archive" | "bad-path" | "unlisted-file" | "digest-mismatch"
  | "version-mismatch" | "package-has-code" | "version-required" | "name-mismatch" | "unknown-source"
  | "bad-manifest"
