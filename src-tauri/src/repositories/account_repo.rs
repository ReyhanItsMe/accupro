use crate::{error::AppError, models::Account};
use rusqlite::{Connection, OptionalExtension, params};
fn row(r: &rusqlite::Row<'_>) -> rusqlite::Result<Account> {
    Ok(Account {
        id: r.get(0)?,
        code: r.get(1)?,
        name: r.get(2)?,
        category: r.get(3)?,
        normal_balance: r.get(4)?,
        is_active: r.get::<_, i64>(5)? != 0,
    })
}
pub fn list(conn: &Connection) -> Result<Vec<Account>, AppError> {
    let mut s=conn.prepare("SELECT id,code,name,category,normal_balance,is_active FROM accounts WHERE is_active=1 ORDER BY code ASC")?;
    Ok(s.query_map([], row)?.collect::<Result<Vec<_>, _>>()?)
}
pub fn get(conn: &Connection, id: &str) -> Result<Option<Account>, AppError> {
    Ok(conn
        .query_row(
            "SELECT id,code,name,category,normal_balance,is_active FROM accounts WHERE id=?1",
            [id],
            row,
        )
        .optional()?)
}
pub fn get_by_code(conn: &Connection, code: &str) -> Result<Option<Account>, AppError> {
    Ok(conn
        .query_row(
            "SELECT id,code,name,category,normal_balance,is_active FROM accounts WHERE code=?1",
            [code],
            row,
        )
        .optional()?)
}
pub fn create(conn: &Connection, a: &Account) -> Result<(), AppError> {
    conn.execute("INSERT INTO accounts(id,code,name,category,normal_balance,is_active) VALUES(?1,?2,?3,?4,?5,1)",params![a.id,a.code,a.name,a.category,a.normal_balance])?;
    Ok(())
}
