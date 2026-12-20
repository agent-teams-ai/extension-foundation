#[derive(Clone, Copy, Debug)]
pub enum Reason {
    InvalidWasm,
    UnsupportedAbi,
    InitializationForbidden,
}
