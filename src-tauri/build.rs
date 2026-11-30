fn main() {
    // Build id dipakai sebagai penanda artefak pada metadata backend lokal.
    println!("cargo:rerun-if-changed=.git/HEAD");
    let build_id = std::process::Command::new("git")
        .args(["rev-parse", "--short", "HEAD"])
        .output()
        .ok()
        .filter(|output| output.status.success())
        .and_then(|output| String::from_utf8(output.stdout).ok())
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "dev".to_string());
    println!("cargo:rustc-env=DENGERIN_BUILD_ID={build_id}");
    tauri_build::build()
}
