use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LocalSession {
    pub id: i64,
    pub user_id: String,
    pub email: String,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub provider: String,
    pub logged_in_at: String,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaveSessionPayload {
    pub user_id: String,
    pub email: String,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub provider: String,
}
