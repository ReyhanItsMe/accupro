use crate::{
    error::AppError,
    models::{LocalSession, SaveSessionPayload},
    repositories::session_repo,
};
use chrono::Utc;
use rusqlite::Connection;
pub fn save_local_session(
    conn: &Connection,
    p: SaveSessionPayload,
) -> Result<LocalSession, AppError> {
    if p.provider != "google" {
        return Err(AppError::AuthProviderComingSoon);
    }
    if p.user_id.trim().is_empty()
        || p.email.trim().is_empty()
        || p.full_name.trim().is_empty()
        || p.user_id.len() > 200
        || p.email.len() > 320
        || p.full_name.len() > 200
        || p.avatar_url.as_ref().is_some_and(|s| s.len() > 2048)
    {
        return Err(AppError::Validation(
            "Profil Google tidak lengkap atau terlalu panjang.".into(),
        ));
    }
    let row = LocalSession {
        id: 1,
        user_id: p.user_id.trim().into(),
        email: p.email.trim().into(),
        full_name: p.full_name.trim().into(),
        avatar_url: p.avatar_url,
        provider: "google".into(),
        logged_in_at: Utc::now().to_rfc3339(),
    };
    session_repo::save(conn, &row)?;
    Ok(row)
}
pub fn get_local_session(conn: &Connection) -> Result<Option<LocalSession>, AppError> {
    session_repo::get(conn)
}
pub fn clear_local_session(conn: &Connection) -> Result<(), AppError> {
    session_repo::clear(conn)
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    #[test]
    fn google_only_and_single_offline_session() {
        let c = db::in_memory().unwrap();
        let p = SaveSessionPayload {
            user_id: "g1".into(),
            email: "g@example.com".into(),
            full_name: "Google User".into(),
            avatar_url: None,
            provider: "google".into(),
        };
        assert!(get_local_session(&c).unwrap().is_none());
        save_local_session(&c, p.clone()).unwrap();
        assert_eq!(get_local_session(&c).unwrap().unwrap().user_id, "g1");
        let mut invalid = p.clone();
        invalid.provider = "email".into();
        assert!(matches!(
            save_local_session(&c, invalid),
            Err(AppError::AuthProviderComingSoon)
        ));
        assert_eq!(get_local_session(&c).unwrap().unwrap().user_id, "g1");
        let mut phone = p.clone();
        phone.provider = "phone".into();
        assert!(matches!(
            save_local_session(&c, phone),
            Err(AppError::AuthProviderComingSoon)
        ));
        clear_local_session(&c).unwrap();
        assert!(get_local_session(&c).unwrap().is_none());
    }
}
