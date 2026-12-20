//! Profile entry policy over the shared closed TEST validator.

use crate::protocol::Reason;

#[path = "../../extism-native-profile/src/preflight-policy.rs"]
mod policy;

pub(crate) fn validate(module: &[u8]) -> Result<(), Reason> {
    policy::validate(module, "title_check_v1")
}
