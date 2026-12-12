//! Only the fixed reviewed WAT specimens are compiled. No caller-supplied WAT
//! or binary encoder is part of the executor interface.

use crate::execution::module_digest;
use crate::protocol::{MODULE_LIMIT, PROFILE};
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::Path;

const SOURCES: &[(&str, &str)] = &[
    ("sum", include_str!("../corpus/sum.wat")),
    ("fuel", include_str!("../corpus/fuel.wat")),
    ("wrong-export", include_str!("../corpus/wrong-export.wat")),
    ("wrong-signature", include_str!("../corpus/wrong-signature.wat")),
    ("forbidden-import", include_str!("../corpus/forbidden-import.wat")),
    ("start", include_str!("../corpus/start.wat")),
    ("initialize", include_str!("../corpus/initialize.wat")),
    ("ctors", include_str!("../corpus/ctors.wat")),
    ("hs-init", include_str!("../corpus/hs-init.wat")),
    ("entry-start", include_str!("../corpus/entry-start.wat")),
    ("nonzero-status", include_str!("../corpus/nonzero-status.wat")),
    ("wrong-output", include_str!("../corpus/wrong-output.wat")),
    ("float", include_str!("../corpus/float.wat")),
    ("memory", include_str!("../corpus/memory.wat")),
];

pub struct Specimen {
    pub name: &'static str,
    pub bytes: Vec<u8>,
}

#[derive(Serialize)]
pub struct Entry {
    pub name: &'static str,
    pub file: String,
    #[serde(rename = "moduleDigest")]
    pub module_digest: String,
    #[serde(rename = "byteLength")]
    pub byte_length: usize,
}

#[derive(Serialize)]
pub struct Manifest {
    #[serde(rename = "schemaVersion")]
    pub schema_version: u8,
    pub profile: &'static str,
    pub compiler: &'static str,
    pub fixtures: Vec<Entry>,
}

pub fn compile() -> io::Result<Vec<Specimen>> {
    let mut compiled = Vec::with_capacity(SOURCES.len() + 1);
    for (name, source) in SOURCES {
        let bytes = wat::parse_str(source).map_err(|_| io::Error::other("fixed-wat-compilation-failed"))?;
        if bytes.len() > MODULE_LIMIT {
            return Err(io::Error::other("fixed-wat-exceeds-module-limit"));
        }
        compiled.push(Specimen { name, bytes });
    }
    // The malformed control is a truncated actual tool output, not a handwritten
    // binary. It has its own real digest and cannot be mistaken for tampering.
    let mut truncated = compiled[0].bytes.clone();
    truncated.pop();
    compiled.push(Specimen { name: "malformed", bytes: truncated });
    Ok(compiled)
}

fn write_new(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = OpenOptions::new().write(true).create_new(true).open(path)?;
    file.write_all(bytes)
}

pub fn write(directory: &Path) -> io::Result<Manifest> {
    let specimens = compile()?;
    fs::create_dir_all(directory)?;
    if fs::read_dir(directory)?.next().is_some() {
        return Err(io::Error::other("corpus-directory-not-empty"));
    }
    let mut fixtures = Vec::with_capacity(specimens.len());
    for specimen in specimens {
        let file = format!("{}.wasm", specimen.name);
        write_new(&directory.join(&file), &specimen.bytes)?;
        fixtures.push(Entry {
            name: specimen.name,
            file,
            module_digest: module_digest(&specimen.bytes),
            byte_length: specimen.bytes.len(),
        });
    }
    let manifest = Manifest { schema_version: 1, profile: PROFILE, compiler: "wat@1.264.0", fixtures };
    let bytes = serde_json::to_vec_pretty(&manifest).map_err(io::Error::other)?;
    write_new(&directory.join("corpus.json"), &bytes)?;
    Ok(manifest)
}
