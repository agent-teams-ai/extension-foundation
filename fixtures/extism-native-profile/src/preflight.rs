//! Profile entry policy over the shared closed TEST validator.

use crate::protocol::Reason;

#[path = "preflight-policy.rs"]
mod policy;

pub(crate) fn validate(module: &[u8]) -> Result<(), Reason> {
    policy::validate(module, "sum_u32_v1")
}
