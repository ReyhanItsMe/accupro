use crate::error::AppError;
use rusqlite::{Connection, params};
use std::collections::BTreeMap;
pub fn all(conn: &Connection) -> Result<BTreeMap<String, String>, AppError> {
    let mut stmt = conn.prepare("SELECT key,value FROM app_settings ORDER BY key")?;
    Ok(stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<BTreeMap<_, _>, _>>()?)
}
pub fn set(conn: &Connection, key: &str, value: &str) -> Result<(), AppError> {
    conn.execute("INSERT INTO app_settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",params![key,value])?;
    Ok(())
}
