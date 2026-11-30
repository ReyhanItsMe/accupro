use crate::{error::AppError, models::LicenseState};
use rusqlite::{Connection, OptionalExtension, params};

pub fn get(conn: &Connection) -> Result<Option<LicenseState>, AppError> {
    Ok(conn.query_row("SELECT license_token,license_id,device_id,issued_at,expires_at,last_seen_at,activated_at FROM license_state WHERE id=1", [], |r| Ok(LicenseState {
        license_token: r.get(0)?, license_id: r.get(1)?, device_id: r.get(2)?,
        issued_at: r.get(3)?, expires_at: r.get(4)?, last_seen_at: r.get(5)?, activated_at: r.get(6)?,
    })).optional()?)
}
pub fn save(conn: &Connection, value: &LicenseState) -> Result<(), AppError> {
    conn.execute("INSERT INTO license_state(id,license_token,license_id,device_id,issued_at,expires_at,last_seen_at,activated_at) VALUES(1,?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(id) DO UPDATE SET license_token=excluded.license_token,license_id=excluded.license_id,device_id=excluded.device_id,issued_at=excluded.issued_at,expires_at=excluded.expires_at,last_seen_at=excluded.last_seen_at,activated_at=excluded.activated_at", params![value.license_token,value.license_id,value.device_id,value.issued_at,value.expires_at,value.last_seen_at,value.activated_at])?;
    Ok(())
}
pub fn touch(conn: &Connection, now: i64) -> Result<(), AppError> {
    conn.execute(
        "UPDATE license_state SET last_seen_at=MAX(last_seen_at,?1) WHERE id=1",
        [now],
    )?;
    Ok(())
}
pub fn clear(conn: &Connection) -> Result<(), AppError> {
    conn.execute("DELETE FROM license_state WHERE id=1", [])?;
    Ok(())
}
