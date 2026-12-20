//! Private TEST title ABI; no production execution or admission authority.
#![forbid(unsafe_code)]
#[path = "../../extism-native-profile/src/profile.rs"]
mod profile;
mod preflight;
mod protocol;
pub mod runtime;
