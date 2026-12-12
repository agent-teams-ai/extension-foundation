use serde::Serialize;

pub const PROFILE: &str = "extism-u32-sum-v1";
pub const MODULE_LIMIT: usize = 65_536;
pub const INPUT_LIMIT: usize = 1_024;
pub const STDOUT_LIMIT: usize = 2_048;
pub const MAX_SUM: u64 = 8_589_934_590;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Phase {
    Input,
    Preflight,
    Build,
    Call,
    Output,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Reason {
    InvalidInvocation,
    ModuleTooLarge,
    InputContract,
    ModuleDigestMismatch,
    InvalidWasm,
    UnsupportedAbi,
    InitializationForbidden,
    BuildRefused,
    FuelExhausted,
    ExecutionRefused,
    OutputContract,
}

#[derive(Debug, Eq, PartialEq, Serialize)]
pub struct Sum {
    pub sum: u64,
}

#[derive(Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum Outcome {
    Returned {
        #[serde(rename = "moduleDigest")]
        module_digest: String,
        result: Sum,
    },
    Refused {
        phase: Phase,
        reason: Reason,
    },
}

impl Outcome {
    pub(crate) fn refused(phase: Phase, reason: Reason) -> Self {
        Self::Refused { phase, reason }
    }
}

#[derive(Debug, Serialize)]
pub struct Reply {
    #[serde(rename = "schemaVersion")]
    schema_version: u8,
    profile: &'static str,
    #[serde(flatten)]
    pub outcome: Outcome,
}

impl Reply {
    pub fn new(outcome: Outcome) -> Self {
        Self {
            schema_version: 1,
            profile: PROFILE,
            outcome,
        }
    }
}
