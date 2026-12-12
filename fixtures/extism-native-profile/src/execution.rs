use crate::preflight;
use crate::profile::{GENEROUS_FUEL, bounded_builder};
use crate::protocol::{INPUT_LIMIT, MAX_SUM, MODULE_LIMIT, Outcome, Phase, Reason, Reply, Sum};
use base64::{Engine, engine::general_purpose::STANDARD};
use sha2::{Digest, Sha256};

pub fn module_digest(module: &[u8]) -> String {
    format!("sha256:{:x}", Sha256::digest(module))
}

fn digest_form(value: &str) -> bool {
    value.len() == 71
        && value.starts_with("sha256:")
        && value.as_bytes()[7..]
            .iter()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(byte))
}

fn decode(value: &str, limit: usize) -> Option<Vec<u8>> {
    if value.len() > limit.div_ceil(3) * 4 {
        return None;
    }
    let bytes = STANDARD.decode(value).ok()?;
    (STANDARD.encode(&bytes) == value).then_some(bytes)
}

/// One captured binary, one exact digest, one finite input. This is a TEST
/// consumer API, not a production artifact verifier or execution registry.
pub fn execute(module: &[u8], expected_digest: &str, input: &[u8]) -> Outcome {
    execute_with_fuel(module, expected_digest, input, GENEROUS_FUEL)
}

pub(crate) fn execute_with_fuel(
    module: &[u8],
    expected_digest: &str,
    input: &[u8],
    call_fuel: u64,
) -> Outcome {
    if !digest_form(expected_digest) {
        return Outcome::refused(Phase::Input, Reason::InvalidInvocation);
    }
    if module.len() > MODULE_LIMIT {
        return Outcome::refused(Phase::Input, Reason::ModuleTooLarge);
    }
    if input.len() != 8 {
        return Outcome::refused(Phase::Input, Reason::InputContract);
    }
    if module_digest(module) != expected_digest {
        return Outcome::refused(Phase::Input, Reason::ModuleDigestMismatch);
    }
    if let Err(reason) = preflight::validate(module) {
        return Outcome::refused(Phase::Preflight, reason);
    }
    if !cfg!(all(target_os = "linux", target_arch = "x86_64")) {
        return Outcome::refused(Phase::Build, Reason::BuildRefused);
    }
    let mut plugin = match bounded_builder(module.to_vec(), GENEROUS_FUEL, call_fuel).build() {
        Ok(plugin) => plugin,
        Err(_) => return Outcome::refused(Phase::Build, Reason::BuildRefused),
    };
    let outcome = match plugin.call::<_, &[u8]>("sum_u32_v1", input) {
        Ok(output) => match <[u8; 8]>::try_from(output) {
            Ok(bytes) if u64::from_le_bytes(bytes) <= MAX_SUM => Outcome::Returned {
                module_digest: expected_digest.to_owned(),
                result: Sum { sum: u64::from_le_bytes(bytes) },
            },
            _ => Outcome::refused(Phase::Output, Reason::OutputContract),
        },
        Err(error) => {
            let fuel = error.chain().any(|cause| cause.to_string() == "plugin ran out of fuel");
            Outcome::refused(Phase::Call, if fuel { Reason::FuelExhausted } else { Reason::ExecutionRefused })
        }
    };
    // The borrowed output no longer escapes. Protocol output follows this drop;
    // the existing process runner separately owns actual exit/capture evidence.
    drop(plugin);
    outcome
}

pub fn execute_arguments(arguments: &[String]) -> Reply {
    let [operation, digest, module, input] = arguments else {
        return Reply::new(Outcome::refused(Phase::Input, Reason::InvalidInvocation));
    };
    if operation != "run" || !digest_form(digest) {
        return Reply::new(Outcome::refused(Phase::Input, Reason::InvalidInvocation));
    }
    if module.len() > MODULE_LIMIT.div_ceil(3) * 4 {
        return Reply::new(Outcome::refused(Phase::Input, Reason::ModuleTooLarge));
    }
    let Some(module) = decode(module, MODULE_LIMIT) else {
        return Reply::new(Outcome::refused(Phase::Input, Reason::InvalidInvocation));
    };
    let Some(input) = decode(input, INPUT_LIMIT) else {
        return Reply::new(Outcome::refused(Phase::Input, Reason::InputContract));
    };
    if input.len() > INPUT_LIMIT {
        return Reply::new(Outcome::refused(Phase::Input, Reason::InputContract));
    }
    Reply::new(execute(&module, digest, &input))
}
