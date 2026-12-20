//! Fixed bounded TEST compiler worker. No user native code executes here.
use base64::{Engine, engine::general_purpose::STANDARD};
fn main() {
    let start = std::time::Instant::now();
    let source = std::fs::read("/input/title.wat").expect("test source mount");
    if source.len() > 4096 {
        println!("{{\"status\":\"refused\",\"phase\":\"compile\",\"reason\":\"source-too-large\"}}");
        return;
    }
    let source_text = match std::str::from_utf8(&source) { Ok(v) => v, Err(_) => { println!("{{\"status\":\"refused\",\"phase\":\"compile\",\"reason\":\"invalid-utf8\"}}"); return; } };
    let module = match wat::parse_str(source_text) {
        Ok(v) if v.len() <= 65536 => v,
        _ => {
            println!("{{\"status\":\"refused\",\"phase\":\"compile\",\"reason\":\"compile-refused\"}}");
            return;
        }
    };
    println!("{}", serde_json::json!({"status":"compiled","moduleBase64":STANDARD.encode(&module),"moduleBytes":module.len(),"compileUs":start.elapsed().as_micros()}));
}
