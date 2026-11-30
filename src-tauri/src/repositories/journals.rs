use crate::{
    error::AppError,
    models::{Journal, JournalLine},
};
use rusqlite::{Connection, params};

pub fn list(conn: &Connection) -> Result<Vec<Journal>, AppError> {
    let mut stmt =
        conn.prepare("SELECT id, date, description FROM journals ORDER BY date DESC, id DESC")?;
    let rows = stmt.query_map([], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
        ))
    })?;
    let mut journals = Vec::new();
    for row in rows {
        let (id, date, description) = row?;
        let mut line_stmt = conn.prepare("SELECT account_code, account_name, debit, credit FROM journal_lines WHERE journal_id=?1 ORDER BY id")?;
        let lines = line_stmt
            .query_map([id], |line| {
                Ok(JournalLine {
                    account_code: line.get(0)?,
                    account_name: line.get(1)?,
                    debit: line.get(2)?,
                    credit: line.get(3)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        journals.push(Journal {
            id: format!("JRN-DB-{id:06}"),
            date,
            description,
            lines,
        });
    }
    Ok(journals)
}

pub fn insert(
    conn: &Connection,
    date: &str,
    description: &str,
    lines: &[JournalLine],
) -> Result<Journal, AppError> {
    let tx = conn.unchecked_transaction()?;
    tx.execute(
        "INSERT INTO journals (date, description) VALUES (?1, ?2)",
        params![date, description],
    )?;
    let id = tx.last_insert_rowid();
    for line in lines {
        tx.execute("INSERT INTO journal_lines (journal_id, account_code, account_name, debit, credit) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, line.account_code, line.account_name, line.debit, line.credit])?;
    }
    tx.commit()?;
    Ok(Journal {
        id: format!("JRN-DB-{id:06}"),
        date: date.to_owned(),
        description: description.to_owned(),
        lines: lines.to_vec(),
    })
}
