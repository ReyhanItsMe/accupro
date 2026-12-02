use crate::error::AppError;
use std::path::Path;

/// Native Android APK only: the data key is wrapped by AndroidKeyStore.
/// A Termux CLI is also target_os=android, but has no Tauri/JNI bridge;
/// it uses the development file-key path below instead.
#[cfg(all(target_os = "android", feature = "native"))]
pub fn device_key(_dir: &Path) -> Result<String, AppError> {
    use jni::{
        JavaVM,
        objects::{JObject, JString, JValue},
    };
    let ctx = ndk_context::android_context();
    let vm = unsafe { JavaVM::from_raw(ctx.vm().cast()) }
        .map_err(|e| AppError::Validation(format!("Android Keystore: {e}")))?;
    let mut env = vm
        .attach_current_thread()
        .map_err(|e| AppError::Validation(format!("Android Keystore: {e}")))?;
    let context = std::mem::ManuallyDrop::new(unsafe { JObject::from_raw(ctx.context().cast()) });
    let pkg = env
        .call_method(&*context, "getPackageName", "()Ljava/lang/String;", &[])
        .and_then(|v| v.l())
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let pkg: String = env
        .get_string(&JString::from(pkg))
        .map_err(|e| AppError::Validation(e.to_string()))?
        .into();
    let loader = env
        .call_method(
            &*context,
            "getClassLoader",
            "()Ljava/lang/ClassLoader;",
            &[],
        )
        .and_then(|v| v.l())
        .map_err(|e| AppError::Validation(e.to_string()))?;
    // Debug application IDs may add .debug; MainActivity and helper use the base package.
    let class_name = format!("{}.AccuProDbKey", pkg.trim_end_matches(".debug"));
    let class_str = env
        .new_string(class_name)
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let class_obj = env
        .call_method(
            loader,
            "loadClass",
            "(Ljava/lang/String;)Ljava/lang/Class;",
            &[JValue::Object(&JObject::from(class_str))],
        )
        .and_then(|v| v.l())
        .map_err(|e| AppError::Validation(format!("Keystore bridge: {e}")))?;
    let class = jni::objects::JClass::from(class_obj);
    let result = env
        .call_static_method(
            class,
            "getOrCreate",
            "(Landroid/content/Context;)Ljava/lang/String;",
            &[JValue::Object(&context)],
        )
        .and_then(|v| v.l())
        .map_err(|e| AppError::Validation(format!("Keystore bridge: {e}")))?;
    let key: String = env
        .get_string(&JString::from(result))
        .map_err(|e| AppError::Validation(e.to_string()))?
        .into();
    validate(&key)?;
    Ok(key)
}

/// Termux/desktop only (without `native`): encrypted SQLite with a 0600
/// file-backed development key. This is NOT Android Keystore security.
#[cfg(not(all(target_os = "android", feature = "native")))]
pub fn device_key(dir: &Path) -> Result<String, AppError> {
    use rand::RngCore;
    use std::{fs, io::Write};
    let path = dir.join(".dev_db_key_hex");
    if !path.exists() {
        fs::create_dir_all(dir)?;
        let mut bytes = [0u8; 32];
        rand::rngs::OsRng.fill_bytes(&mut bytes);
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        match options.open(&path) {
            Ok(mut f) => {
                f.write_all(hex::encode(bytes).as_bytes())?;
                f.sync_all()?;
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => (),
            Err(e) => return Err(e.into()),
        }
    }
    let value = fs::read_to_string(path)?;
    let key = value.trim().to_string();
    validate(&key)?;
    Ok(key)
}
fn validate(key: &str) -> Result<(), AppError> {
    if key.len() == 64 && key.bytes().all(|b| b.is_ascii_hexdigit()) {
        Ok(())
    } else {
        Err(AppError::Validation(
            "Kunci database tidak valid; pemulihan diperlukan.".into(),
        ))
    }
}

#[cfg(all(test, not(all(target_os = "android", feature = "native"))))]
mod tests {
    use super::*;

    #[test]
    fn development_key_is_private_and_reused_without_regeneration() {
        let dir = std::env::temp_dir().join(format!("accupro-dev-key-{}", uuid::Uuid::new_v4()));
        let first = device_key(&dir).unwrap();
        assert_eq!(first.len(), 64);
        assert_eq!(device_key(&dir).unwrap(), first);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(dir.join(".dev_db_key_hex"))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o077, 0);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
