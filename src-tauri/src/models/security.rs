use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityStatus {
    pub configured: bool,
    pub unlocked: bool,
    pub biometric_enabled: bool,
    pub retry_after_seconds: i64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoverySetup {
    pub status: SecurityStatus,
    /// Shown once. Never stored in cleartext or returned from status calls.
    pub recovery_code: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PinPayload {
    pub pin: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PinChangePayload {
    pub old_pin: String,
    pub new_pin: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PinRecoveryPayload {
    pub recovery_code: String,
    pub new_pin: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BiometricSettingPayload {
    pub pin: String,
    pub enabled: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortableImportPayload {
    pub encrypted_data: String,
    pub recovery_code: String,
    #[serde(default)]
    pub pin: String,
}
