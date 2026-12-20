use crate::{preflight, profile::{bounded_builder, GENEROUS_FUEL}};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::time::Instant;

#[derive(Serialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum Outcome {
    Returned { result: &'static str },
    Refused { phase: &'static str, reason: &'static str },
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    outcome: Outcome,
    module_digest: String,
    build_us: u128,
    call_us: u128,
    drop_us: u128,
    call_fuel: u64,
}
fn refused(phase: &'static str, reason: &'static str) -> Outcome { Outcome::Refused {phase, reason} }
/// Captured module and UTF8 input only. Host retains grants and effect authority.
pub fn execute(module: &[u8], title: &str, scarce: bool) -> Reply {
    let mut reply = Reply {outcome: refused("input", "input-too-large"), module_digest: String::new(),
        build_us: 0, call_us: 0, drop_us: 0, call_fuel: if scarce {1} else {GENEROUS_FUEL}};
    if title.len() > 256 { return reply; }
    if module.len() > 65_536 { reply.outcome = refused("preflight", "module-too-large"); return reply; }
    reply.module_digest = format!("sha256:{:x}", Sha256::digest(module));
    if preflight::validate(module).is_err() { reply.outcome = refused("preflight", "unsupported-abi"); return reply; }
    let mut input = [0_u8;264];
    input[..8].copy_from_slice(&(title.len() as u64).to_le_bytes());
    input[8..8+title.len()].copy_from_slice(title.as_bytes());
    let start = Instant::now();
    let mut plugin = match bounded_builder(module.to_vec(), GENEROUS_FUEL, reply.call_fuel).build() {
        Ok(p) => p,
        Err(_) => { reply.outcome = refused("build", "build-refused"); return reply; }
    };
    reply.build_us = start.elapsed().as_micros();
    let start = Instant::now();
    reply.outcome = match plugin.call::<_, &[u8]>("title_check_v1", input.as_slice()) {
        Ok(bytes) => match <[u8;8]>::try_from(bytes).map(u64::from_le_bytes) {
            Ok(0) => Outcome::Returned {result: "fits"},
            Ok(1) => Outcome::Returned {result: "remark"},
            _ => refused("output", "output-contract"),
        },
        Err(error) => refused("call", if error.chain().any(|e| e.to_string() == "plugin ran out of fuel") {"fuel-exhausted"} else {"execution-refused"}),
    };
    reply.call_us = start.elapsed().as_micros();
    let start = Instant::now();
    drop(plugin);
    reply.drop_us = start.elapsed().as_micros();
    reply
}
