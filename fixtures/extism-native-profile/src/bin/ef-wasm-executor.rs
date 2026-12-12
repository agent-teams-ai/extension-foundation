#![forbid(unsafe_code)]

use extension_foundation_extism_native_profile_qualification::execution::execute_arguments;
use extension_foundation_extism_native_profile_qualification::protocol::{Outcome, Phase, Reason, Reply, STDOUT_LIMIT};
use std::io::Write;

fn main() {
    std::panic::set_hook(Box::new(|_| eprintln!("native-infrastructure-failure")));
    let arguments = std::env::args_os()
        .skip(1)
        .take(5)
        .map(|argument| argument.into_string())
        .collect::<Result<Vec<_>, _>>();
    let reply = match arguments {
        Ok(arguments) => execute_arguments(&arguments),
        Err(_) => Reply::new(Outcome::Refused { phase: Phase::Input, reason: Reason::InvalidInvocation }),
    };
    let Ok(mut bytes) = serde_json::to_vec(&reply) else {
        eprintln!("native-protocol-encoding-failed");
        std::process::exit(1);
    };
    bytes.push(b'\n');
    if bytes.len() > STDOUT_LIMIT || std::io::stdout().lock().write_all(&bytes).is_err() {
        eprintln!("native-protocol-write-failed");
        std::process::exit(1);
    }
}
