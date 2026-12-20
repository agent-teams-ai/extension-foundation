//! Closed TEST policy over the mature validator, never a second binary parser.

use crate::protocol::Reason;
use std::collections::BTreeSet;
use wasmparser::{Encoding, ExternalKind, FuncType, Parser, Payload, TypeRef, ValType, Validator, WasmFeatures};

const ENTRY: &str = "title_check_v1";
const INITIALIZERS: [&str; 4] = ["_initialize", "__wasm_call_ctors", "hs_init", "_start"];

fn integer(value: &ValType) -> bool {
    matches!(value, ValType::I32 | ValType::I64)
}

fn import_signature(name: &str, ty: &FuncType) -> bool {
    let (parameters, results): (&[ValType], &[ValType]) = match name {
        "input_length" => (&[], &[ValType::I64]),
        "input_load_u64" | "alloc" => (&[ValType::I64], &[ValType::I64]),
        "store_u64" | "output_set" => (&[ValType::I64, ValType::I64], &[]),
        _ => return false,
    };
    ty.params() == parameters && ty.results() == results
}

pub(crate) fn validate(module: &[u8]) -> Result<(), Reason> {
    let features = WasmFeatures::MVP & !WasmFeatures::FLOATS;
    Validator::new_with_features(features)
        .validate_all(module)
        .map_err(|_| Reason::InvalidWasm)?;

    let mut types = Vec::new();
    let mut imports = BTreeSet::new();
    let mut functions = Vec::new();
    let mut entry = None;
    let mut name_sections = 0;

    for payload in Parser::new(0).parse_all(module) {
        match payload.map_err(|_| Reason::InvalidWasm)? {
            Payload::Version { num: 1, encoding: Encoding::Module, .. } => {}
            Payload::TypeSection(section) => {
                for ty in section.into_iter_err_on_gc_types() {
                    let ty = ty.map_err(|_| Reason::UnsupportedAbi)?;
                    if types.len() == 16
                        || !ty.params().iter().chain(ty.results()).all(integer)
                    {
                        return Err(Reason::UnsupportedAbi);
                    }
                    types.push(ty);
                }
            }
            Payload::ImportSection(section) => {
                for import in section.into_imports() {
                    let import = import.map_err(|_| Reason::InvalidWasm)?;
                    let TypeRef::Func(index) = import.ty else {
                        return Err(Reason::UnsupportedAbi);
                    };
                    let ty = types.get(index as usize).ok_or(Reason::InvalidWasm)?;
                    if import.module != "extism:host/env"
                        || !import_signature(import.name, ty)
                        || !imports.insert(import.name)
                    {
                        return Err(Reason::UnsupportedAbi);
                    }
                }
            }
            Payload::FunctionSection(section) => {
                for index in section {
                    if functions.len() == 32 {
                        return Err(Reason::UnsupportedAbi);
                    }
                    functions.push(index.map_err(|_| Reason::InvalidWasm)?);
                }
            }
            Payload::ExportSection(section) => {
                for export in section {
                    let export = export.map_err(|_| Reason::InvalidWasm)?;
                    if INITIALIZERS.contains(&export.name) {
                        return Err(Reason::InitializationForbidden);
                    }
                    if export.name != ENTRY || export.kind != ExternalKind::Func || entry.is_some() {
                        return Err(Reason::UnsupportedAbi);
                    }
                    entry = Some(export.index);
                }
            }
            Payload::StartSection { .. } => return Err(Reason::InitializationForbidden),
            Payload::CodeSectionStart { count, .. } if count <= 32 => {}
            Payload::CodeSectionEntry(body) => {
                let mut locals = 0_u32;
                for local in body.get_locals_reader().map_err(|_| Reason::InvalidWasm)? {
                    let (count, ty) = local.map_err(|_| Reason::InvalidWasm)?;
                    locals = locals.checked_add(count).ok_or(Reason::UnsupportedAbi)?;
                    if locals > 64 || !integer(&ty) {
                        return Err(Reason::UnsupportedAbi);
                    }
                }
            }
            Payload::CustomSection(section) => {
                name_sections += 1;
                if name_sections > 1 || section.name() != "name" || section.data().len() > 4_096 {
                    return Err(Reason::UnsupportedAbi);
                }
            }
            Payload::End(_) => {}
            _ => return Err(Reason::UnsupportedAbi),
        }
    }

    if imports.len() != 5 {
        return Err(Reason::UnsupportedAbi);
    }
    let index = entry
        .and_then(|index| (index as usize).checked_sub(imports.len()))
        .ok_or(Reason::UnsupportedAbi)?;
    let ty = functions
        .get(index)
        .and_then(|index| types.get(*index as usize))
        .ok_or(Reason::UnsupportedAbi)?;
    if !ty.params().is_empty() || ty.results() != [ValType::I32] {
        return Err(Reason::UnsupportedAbi);
    }
    Ok(())
}
