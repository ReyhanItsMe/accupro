use super::license_service::{dev_device_id, device_id};
use crate::error::AppError;
use std::path::Path;
#[cfg(not(target_os = "android"))]
pub fn native_device_id(root: &Path) -> Result<String, AppError> {
    dev_device_id(root)
}

#[cfg(target_os = "android")]
pub fn native_device_id(_root: &Path) -> Result<String, AppError> {
    use jni::{
        JavaVM,
        objects::{JObject, JString, JValue},
    };
    let ctx = ndk_context::android_context();
    let vm = unsafe { JavaVM::from_raw(ctx.vm().cast()) }
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let mut env = vm
        .attach_current_thread()
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let context = std::mem::ManuallyDrop::new(unsafe { JObject::from_raw(ctx.context().cast()) });
    let resolver = env
        .call_method(
            &*context,
            "getContentResolver",
            "()Landroid/content/ContentResolver;",
            &[],
        )
        .and_then(|v| v.l())
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let setting = env
        .new_string("android_id")
        .map_err(|e| AppError::Validation(e.to_string()))?;
    let setting_obj = JObject::from(setting);
    let value = env
        .call_static_method(
            "android/provider/Settings$Secure",
            "getString",
            "(Landroid/content/ContentResolver;Ljava/lang/String;)Ljava/lang/String;",
            &[JValue::Object(&resolver), JValue::Object(&setting_obj)],
        )
        .and_then(|v| v.l())
        .map_err(|e| AppError::Validation(e.to_string()))?;
    if value.is_null() {
        return Err(AppError::Validation("ANDROID_ID tidak tersedia.".into()));
    }
    let raw: String = env
        .get_string(&JString::from(value))
        .map_err(|e| AppError::Validation(e.to_string()))?
        .into();
    if raw.is_empty() {
        return Err(AppError::Validation("ANDROID_ID kosong.".into()));
    }
    Ok(device_id(&raw))
}
