use super::schema;
use crate::error::AppError;
use rusqlite::{Connection, backup::Backup};
use std::{fs, path::Path, time::Duration};

pub fn open_database(path: &Path) -> Result<Connection, AppError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let conn = Connection::open(path)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;")?;
    // Preserve a consistent snapshot before migrating v1/v2/v3; never overwrite it.
    let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if (1..=3).contains(&version) {
        let safety = path.with_extension(format!("v{version}-pre-migration.db"));
        if !safety.exists() {
            let mut dest = Connection::open(&safety)?;
            Backup::new(&conn, &mut dest)?.run_to_completion(
                100,
                Duration::from_millis(25),
                None,
            )?;
        }
    }
    schema::run_migrations(&conn)?;
    Ok(conn)
}
pub fn in_memory() -> Result<Connection, AppError> {
    let conn = Connection::open_in_memory()?;
    conn.execute_batch("PRAGMA foreign_keys=ON;")?;
    schema::run_migrations(&conn)?;
    Ok(conn)
}
