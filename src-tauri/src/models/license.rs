use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct LicensePayload {
    pub license_id: String,
    pub device_id: String,
    pub plan: String,
    pub issued_at: i64,
    pub expires_at: i64,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LicenseState {
    pub license_token: String,
    pub license_id: String,
    pub device_id: String,
    pub issued_at: i64,
    pub expires_at: i64,
    pub last_seen_at: i64,
    pub activated_at: i64,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LicenseStatus {
    pub status: String,
    pub license_id: Option<String>,
    pub device_id: String,
    pub expires_at: Option<i64>,
    pub days_remaining: Option<i64>,
    pub is_expiring_soon: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivateLicensePayload {
    pub license_token: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceIdResponse {
    pub device_id: String,
}
