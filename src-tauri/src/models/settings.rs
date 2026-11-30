use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Deserialize)]
pub struct SetSettingPayload {
    pub key: String,
    pub value: String,
}
#[derive(Debug, Clone, Deserialize)]
pub struct RestorePayload {
    pub backup_filename: String,
    #[serde(default)]
    pub pin: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct StorageInfo {
    pub db_size_bytes: u64,
    pub backup_directory: String,
    pub backups: Vec<String>,
}
