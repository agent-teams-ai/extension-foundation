#![forbid(unsafe_code)]

use extension_foundation_extism_native_profile_qualification::corpus;
use std::io::Write;
use std::path::Path;

fn main() {
    let arguments: Vec<_> = std::env::args_os().skip(1).take(3).collect();
    let result = match arguments.as_slice() {
        [operation, directory] if operation == "build" => corpus::write(Path::new(directory)),
        _ => Err(std::io::Error::other("invalid-corpus-invocation")),
    };
    let Ok(manifest) = result else {
        eprintln!("fixed-corpus-build-failed");
        std::process::exit(1);
    };
    let Ok(mut encoded) = serde_json::to_vec(&manifest) else {
        eprintln!("fixed-corpus-encoding-failed");
        std::process::exit(1);
    };
    encoded.push(b'\n');
    if std::io::stdout().lock().write_all(&encoded).is_err() {
        eprintln!("fixed-corpus-write-failed");
        std::process::exit(1);
    }
}
