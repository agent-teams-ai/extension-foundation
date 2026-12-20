fn main() {
    let input = std::fs::read("/input/title.wasm").ok().zip(std::fs::read_to_string("/input/title.txt").ok());
    let Some((module, title)) = input else {
        println!("{{\"status\":\"refused\",\"phase\":\"input\",\"reason\":\"input-contract\"}}");
        return;
    };
    let scarce = std::env::args().nth(1).as_deref() == Some("scarce");
    let reply = extension_foundation_extism_title_profile_qualification::runtime::execute(&module, &title, scarce);
    println!("{}", serde_json::to_string(&reply).expect("fixed bounded reply"));
}
