use crate::corpus;
use crate::execution::{execute, execute_arguments, execute_with_fuel, module_digest};
use crate::preflight;
use crate::profile::build_attempts;
use crate::protocol::{MODULE_LIMIT, Outcome, Phase, Reason, Reply, STDOUT_LIMIT, Sum};
use base64::{Engine, engine::general_purpose::STANDARD};

const SUM_WAT: &str = include_str!("../corpus/sum.wat");

fn specimen(name: &str) -> Vec<u8> {
    corpus::compile()
        .expect("actual locked WAT compiler")
        .into_iter()
        .find(|specimen| specimen.name == name)
        .expect("fixed specimen")
        .bytes
}

fn input(left: u32, right: u32) -> [u8; 8] {
    let mut input = [0_u8; 8];
    input[..4].copy_from_slice(&left.to_le_bytes());
    input[4..].copy_from_slice(&right.to_le_bytes());
    input
}

fn returned(bytes: &[u8], sum: u64) -> Outcome {
    Outcome::Returned { module_digest: module_digest(bytes), result: Sum { sum } }
}

fn additional(definitions: &str) -> Vec<u8> {
    let source = SUM_WAT.strip_suffix(")\n").expect("fixed module ending");
    wat::parse_str(format!("{source}\n{definitions}\n)" )).expect("official WAT compiler")
}

#[test]
fn captured_binary_produces_independent_exact_sum_vectors() {
    let module = specimen("sum");
    let digest = module_digest(&module);
    for (left, right, expected) in [
        (7, 3, 10),
        (0, 0, 0),
        (u32::MAX, 1, 4_294_967_296),
        (u32::MAX, u32::MAX, 8_589_934_590),
    ] {
        assert_eq!(execute(&module, &digest, &input(left, right)), returned(&module, expected));
    }
}

#[test]
fn digest_size_and_input_refusals_precede_native_construction() {
    let module = specimen("sum");
    let digest = module_digest(&module);
    let before = build_attempts();
    assert_eq!(execute(&module, &format!("sha256:{}", "0".repeat(64)), &input(7, 3)),
        Outcome::refused(Phase::Input, Reason::ModuleDigestMismatch));
    assert_eq!(execute(&module, "not-a-digest", &input(7, 3)),
        Outcome::refused(Phase::Input, Reason::InvalidInvocation));
    for input in [vec![], vec![0; 7], vec![0; 9], vec![0; 1_025]] {
        assert_eq!(execute(&module, &digest, &input),
            Outcome::refused(Phase::Input, Reason::InputContract));
    }
    let mut oversized = module.clone();
    oversized.resize(MODULE_LIMIT + 1, 0);
    assert_eq!(execute(&oversized, &module_digest(&oversized), &input(7, 3)),
        Outcome::refused(Phase::Input, Reason::ModuleTooLarge));
    // Base64 rounds to whole triples: 65,536 and 65,537 decoded bytes can
    // have the same encoded length. The decoded bound must still discriminate.
    let encoded = vec!["run".to_owned(), module_digest(&oversized), STANDARD.encode(&oversized), STANDARD.encode(input(7, 3))];
    assert_eq!(execute_arguments(&encoded).outcome,
        Outcome::refused(Phase::Input, Reason::ModuleTooLarge));
    assert_eq!(build_attempts(), before);
}

#[test]
fn closed_abi_and_initializers_refuse_before_the_native_builder() {
    let before = build_attempts();
    for (name, reason) in [
        ("wrong-export", Reason::UnsupportedAbi),
        ("wrong-signature", Reason::UnsupportedAbi),
        ("forbidden-import", Reason::UnsupportedAbi),
        ("start", Reason::InitializationForbidden),
        ("initialize", Reason::InitializationForbidden),
        ("ctors", Reason::InitializationForbidden),
        ("hs-init", Reason::InitializationForbidden),
        ("entry-start", Reason::InitializationForbidden),
        ("float", Reason::InvalidWasm),
        ("memory", Reason::UnsupportedAbi),
        ("malformed", Reason::InvalidWasm),
    ] {
        let module = specimen(name);
        assert_eq!(execute(&module, &module_digest(&module), &input(7, 3)),
            Outcome::refused(Phase::Preflight, reason), "{name}");
    }
    // PluginBuilder accepts WAT, but this executable profile accepts only binary.
    assert_eq!(execute(SUM_WAT.as_bytes(), &module_digest(SUM_WAT.as_bytes()), &input(7, 3)),
        Outcome::refused(Phase::Preflight, Reason::InvalidWasm));
    assert_eq!(build_attempts(), before, "No preflight refusal may reach construction");
}

#[test]
fn closed_policy_bounds_function_types_functions_locals_and_names() {
    assert_eq!(preflight::validate(&additional(&"(func)\n".repeat(31))), Ok(()));
    assert_eq!(preflight::validate(&additional(&"(func)\n".repeat(32))), Err(Reason::UnsupportedAbi));
    assert_eq!(preflight::validate(&additional(&format!("(func (local {}))", "i32 ".repeat(64)))), Ok(()));
    assert_eq!(preflight::validate(&additional(&format!("(func (local {}))", "i32 ".repeat(65)))), Err(Reason::UnsupportedAbi));

    // Twelve explicit unused signatures plus the sum module's four distinct
    // signatures reach 16; one more is a real validator-readable refusal.
    let signatures = |count: usize| (0..count)
        .map(|count| format!("(type (func (param {})))", "i32 ".repeat(count)))
        .collect::<Vec<_>>()
        .join("\n");
    assert_eq!(preflight::validate(&additional(&signatures(12))), Ok(()));
    assert_eq!(preflight::validate(&additional(&signatures(13))), Err(Reason::UnsupportedAbi));
    let long_name = format!("(func ${})", "x".repeat(4_100));
    assert_eq!(preflight::validate(&additional(&long_name)), Err(Reason::UnsupportedAbi));
}

#[test]
fn duplicated_kernel_import_and_extra_export_are_not_an_abi_match() {
    let duplicate = wat::parse_str(SUM_WAT.replace("\"input_load_u64\"", "\"alloc\""))
        .expect("type-correct duplicated import");
    assert_eq!(preflight::validate(&duplicate), Err(Reason::UnsupportedAbi));
    assert_eq!(preflight::validate(&additional("(func (export \"other\"))")), Err(Reason::UnsupportedAbi));
    assert_eq!(preflight::validate(&additional("(table 1 funcref)")), Err(Reason::UnsupportedAbi));
    assert_eq!(preflight::validate(&additional("(global i32 (i32.const 0))")), Err(Reason::UnsupportedAbi));
}

#[test]
fn native_return_status_output_length_and_output_value_are_checked() {
    let status = specimen("nonzero-status");
    assert_eq!(execute(&status, &module_digest(&status), &input(7, 3)),
        Outcome::refused(Phase::Call, Reason::ExecutionRefused));
    let length = specimen("wrong-output");
    assert_eq!(execute(&length, &module_digest(&length), &input(7, 3)),
        Outcome::refused(Phase::Output, Reason::OutputContract));

    // Actual compiled multiplication returns a valid eight-byte value outside
    // this operation's range; a length-only validator would accept it.
    let out_of_range = wat::parse_str(SUM_WAT.replace("(i64.add", "(i64.mul"))
        .expect("fixed range-refusal WAT control");
    assert_eq!(execute(&out_of_range, &module_digest(&out_of_range), &input(u32::MAX, u32::MAX)),
        Outcome::refused(Phase::Output, Reason::OutputContract));
}

#[test]
fn finite_fuel_control_completes_with_headroom_and_stops_at_selected_budget() {
    let module = specimen("fuel");
    let digest = module_digest(&module);
    assert_eq!(execute_with_fuel(&module, &digest, &input(7, 3), 50_000_000), returned(&module, 10));
    assert_eq!(execute(&module, &digest, &input(7, 3)),
        Outcome::refused(Phase::Call, Reason::FuelExhausted));
    let useful = specimen("sum");
    assert_eq!(execute(&useful, &module_digest(&useful), &input(7, 3)), returned(&useful, 10));
}

#[test]
fn canonical_cli_encoding_and_bounded_protocol_do_not_echo_payloads() {
    let module = specimen("sum");
    let encoded = vec!["run".to_owned(), module_digest(&module), STANDARD.encode(&module), STANDARD.encode(input(7, 3))];
    assert_eq!(execute_arguments(&encoded).outcome, returned(&module, 10));
    let mut changed = encoded.clone();
    changed[2].push(' ');
    assert_eq!(execute_arguments(&changed).outcome,
        Outcome::refused(Phase::Input, Reason::InvalidInvocation));
    changed = encoded.clone();
    changed[3] = changed[3].trim_end_matches('=').to_owned();
    assert_eq!(execute_arguments(&changed).outcome,
        Outcome::refused(Phase::Input, Reason::InputContract));
    changed = encoded.clone();
    changed.push("extra".to_owned());
    assert_eq!(execute_arguments(&changed).outcome,
        Outcome::refused(Phase::Input, Reason::InvalidInvocation));
    changed = encoded;
    changed[3] = "DO_NOT_ECHO_INPUT_OR_MODULE".to_owned();
    let encoded_reply = serde_json::to_vec(&execute_arguments(&changed)).expect("bounded reply");
    assert!(encoded_reply.len() + 1 <= STDOUT_LIMIT);
    assert!(!String::from_utf8(encoded_reply).expect("JSON UTF-8").contains(&changed[3]));
    let success = serde_json::to_value(Reply::new(returned(&module, 10))).expect("success protocol");
    assert_eq!(success, serde_json::json!({"schemaVersion": 1, "profile": "extism-u32-sum-v1",
        "status": "returned", "moduleDigest": module_digest(&module), "result": {"sum": 10}}));
}
