// Prevents a console window on Windows in native release builds.
#![cfg_attr(
    all(feature = "native", not(debug_assertions)),
    windows_subsystem = "windows"
)]

#[cfg(feature = "native")]
fn main() {
    accupro_lib::run();
}

#[cfg(not(feature = "native"))]
fn main() {
    eprintln!(
        "Native shell requires --features native. For Termux use cargo run --no-default-features --features dev-server --bin dev_server."
    );
}
