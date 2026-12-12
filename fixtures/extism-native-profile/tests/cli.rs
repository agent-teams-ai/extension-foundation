#![forbid(unsafe_code)]

use base64::{Engine, engine::general_purpose::STANDARD};
use extension_foundation_extism_native_profile_qualification::corpus;
use extension_foundation_extism_native_profile_qualification::execution::module_digest;
use serde_json::{Value, json};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_DIRECTORY: AtomicU64 = AtomicU64::new(0);

struct Directory(PathBuf);

impl Directory {
    fn new() -> Self {
        let root = std::env::temp_dir();
        let path = root.join(format!("ef-wasm-native-{}-{}", std::process::id(), NEXT_DIRECTORY.fetch_add(1, Ordering::Relaxed)));
        fs::create_dir(&path).expect("own fresh native test directory");
        Self(path)
    }
}

impl Drop for Directory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn actual_cli_fuel_exit_and_later_useful_child_ignore_ambient_debug_effects() {
    let directory = Directory::new();
    let specimens = corpus::compile().expect("actual locked WAT compiler");
    let input = [7_u8, 0, 0, 0, 3, 0, 0, 0];
    for (name, expected) in [
        ("fuel", json!({"schemaVersion": 1, "profile": "extism-u32-sum-v1", "status": "refused", "phase": "call", "reason": "fuel-exhausted"})),
        ("sum", json!({"schemaVersion": 1, "profile": "extism-u32-sum-v1", "status": "returned", "result": {"sum": 10}})),
    ] {
        let module = specimens.iter().find(|specimen| specimen.name == name).expect("fixed specimen");
        let mut expected = expected;
        if name == "sum" {
            expected["moduleDigest"] = module_digest(&module.bytes).into();
        }
        let output = Command::new(env!("CARGO_BIN_EXE_ef-wasm-executor"))
            .args(["run", &module_digest(&module.bytes), &STANDARD.encode(&module.bytes), &STANDARD.encode(input)])
            .current_dir(&directory.0)
            .env("EXTISM_DEBUG", "1")
            .env("EXTISM_COREDUMP", directory.0.join("unexpected-core"))
            .env("EXTISM_MEMDUMP", directory.0.join("unexpected-memory"))
            .env("EXTISM_PROFILE", "jitdump")
            .output()
            .expect("actual finite native child");
        assert!(output.status.success(), "native infrastructure failure");
        assert!(output.stderr.is_empty(), "no input or upstream diagnostics");
        assert!(output.stdout.len() <= 2_048);
        assert_eq!(output.stdout.iter().filter(|byte| **byte == b'\n').count(), 1);
        assert_eq!(serde_json::from_slice::<Value>(&output.stdout).expect("one typed reply"), expected);
        assert_eq!(fs::read_dir(&directory.0).expect("debug effect observation").count(), 0);
        // Command::output has joined this original native process before the
        // subsequent useful child is launched. JSON makes no exit claim.
    }
}

#[test]
fn actual_corpus_command_emits_locked_tool_bytes_and_refuses_overwrite() {
    let directory = Directory::new();
    let output = Command::new(env!("CARGO_BIN_EXE_ef-wasm-corpus"))
        .arg("build").arg(&directory.0).output().expect("fixed native corpus command");
    assert!(output.status.success());
    assert!(output.stderr.is_empty());
    let manifest: Value = serde_json::from_slice(&output.stdout).expect("corpus manifest");
    assert_eq!(manifest["compiler"], "wat@1.264.0");
    assert_eq!(manifest["fixtures"].as_array().expect("fixture rows").len(), 15);
    assert_eq!(serde_json::from_slice::<Value>(&fs::read(directory.0.join("corpus.json")).expect("persisted manifest")).expect("manifest JSON"), manifest);
    let sum = fs::read(directory.0.join("sum.wasm")).expect("real binary corpus");
    assert_eq!(sum, wat::parse_str(include_str!("../corpus/sum.wat")).expect("official WAT compiler"));
    assert_eq!(manifest["fixtures"][0]["moduleDigest"], module_digest(&sum));
    assert_eq!(manifest["fixtures"][0]["byteLength"], sum.len());
    let repeated = Command::new(env!("CARGO_BIN_EXE_ef-wasm-corpus"))
        .arg("build").arg(&directory.0).output().expect("repeat corpus command");
    assert!(!repeated.status.success());
    assert_eq!(repeated.stderr, b"fixed-corpus-build-failed\n");
    assert!(repeated.stdout.is_empty());
    assert_eq!(fs::read(directory.0.join("sum.wasm")).expect("preserved original binary"), sum);
}
