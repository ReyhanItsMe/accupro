#[cfg(feature = "native")]
fn main() {
    tauri_build::build();
}

#[cfg(not(feature = "native"))]
fn main() {}
