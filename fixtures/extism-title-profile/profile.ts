/** Closed source roster for this private TEST profile; safe to import as data. */
export const titleRuntimeProfile = Object.freeze({
  id: "extism-title-rule-test-v1",
  target: "wasm32/extism-v1",
  imageSourceLabel: "agent-teams.title-native-source",
  nativeSources: Object.freeze([
    "fixtures/extism-title-profile/Cargo.toml",
    "fixtures/extism-title-profile/Cargo.lock",
    "fixtures/extism-title-profile/rust-toolchain.toml",
    "fixtures/extism-title-profile/Dockerfile",
    "fixtures/extism-title-profile/profile.ts",
    "fixtures/extism-title-profile/src/lib.rs",
    "fixtures/extism-title-profile/src/protocol.rs",
    "fixtures/extism-title-profile/src/preflight.rs",
    "fixtures/extism-title-profile/src/runtime.rs",
    "fixtures/extism-title-profile/src/bin/ef-title-compile.rs",
    "fixtures/extism-title-profile/src/bin/ef-title-worker.rs",
    "fixtures/extism-native-profile/src/profile.rs",
    "fixtures/extism-native-profile/src/preflight-policy.rs",
  ]),
} as const);
