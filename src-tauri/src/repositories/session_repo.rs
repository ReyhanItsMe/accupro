use crate::{error::AppError, models::LocalSession};
use rusqlite::{Connection, OptionalExtension, params};
pub fn get(conn: &Connection) -> Result<Option<LocalSession>, AppError> {
    Ok(conn.query_row("SELECT id,user_id,email,full_name,avatar_url,provider,logged_in_at FROM local_session WHERE id=1",[],|r|Ok(LocalSession{id:r.get(0)?,user_id:r.get(1)?,email:r.get(2)?,full_name:r.get(3)?,avatar_url:r.get(4)?,provider:r.get(5)?,logged_in_at:r.get(6)?})).optional()?)
}
pub fn save(conn: &Connection, s: &LocalSession) -> Result<(), AppError> {
    conn.execute("INSERT INTO local_session(id,user_id,email,full_name,avatar_url,provider,logged_in_at) VALUES(1,?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id,email=excluded.email,full_name=excluded.full_name,avatar_url=excluded.avatar_url,provider=excluded.provider,logged_in_at=excluded.logged_in_at",params![s.user_id,s.email,s.full_name,s.avatar_url,s.provider,s.logged_in_at])?;
    Ok(())
}
pub fn clear(conn: &Connection) -> Result<(), AppError> {
    conn.execute("DELETE FROM local_session WHERE id=1", [])?;
    Ok(())
}
