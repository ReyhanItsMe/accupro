use ed25519_dalek::SigningKey;
use rand::rngs::OsRng;
use std::{fs::OpenOptions, io::Write};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let key = SigningKey::generate(&mut OsRng);
    let path = std::path::Path::new(".license_private.key");
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(path)?;
    file.write_all(hex::encode(key.to_bytes()).as_bytes())?;
    file.sync_all()?;
    println!(
        "Private seed tersimpan di {}. JANGAN bagikan file ini.",
        path.display()
    );
    println!(
        "ACCU_PUBLIC_KEY_HEX={}",
        hex::encode(key.verifying_key().to_bytes())
    );
    Ok(())
}
