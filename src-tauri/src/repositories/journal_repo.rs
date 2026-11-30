use crate::{
    error::AppError,
    models::{Journal, JournalEntry, LedgerRow, ReportRow},
};
use rusqlite::{Connection, params};

pub fn insert(conn: &Connection, j: &Journal) -> Result<(), AppError> {
    let tx = conn.unchecked_transaction()?;
    tx.execute("INSERT INTO journals(id,reference_no,transaction_date,description,created_at) VALUES(?1,?2,?3,?4,?5)",params![j.id,j.reference_no,j.transaction_date,j.description,j.created_at])?;
    for e in &j.entries {
        tx.execute("INSERT INTO journal_entries(id,journal_id,account_id,debit,credit,memo) VALUES(?1,?2,?3,?4,?5,?6)",params![e.id,e.journal_id,e.account_id,e.debit,e.credit,e.memo])?;
    }
    tx.commit()?;
    Ok(())
}
fn entries(conn: &Connection, id: &str) -> Result<Vec<JournalEntry>, AppError> {
    let mut stmt=conn.prepare("SELECT e.id,e.journal_id,e.account_id,a.code,a.name,e.debit,e.credit,e.memo FROM journal_entries e JOIN accounts a ON a.id=e.account_id WHERE e.journal_id=?1 ORDER BY e.rowid")?;
    Ok(stmt
        .query_map([id], |r| {
            Ok(JournalEntry {
                id: r.get(0)?,
                journal_id: r.get(1)?,
                account_id: r.get(2)?,
                account_code: r.get(3)?,
                account_name: r.get(4)?,
                debit: r.get(5)?,
                credit: r.get(6)?,
                memo: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}
pub fn list(
    conn: &Connection,
    search: &str,
    start: &str,
    end: &str,
    limit: u32,
    offset: u32,
) -> Result<Vec<Journal>, AppError> {
    let mut stmt=conn.prepare("SELECT id,reference_no,transaction_date,description,created_at FROM journals WHERE (?1='' OR description LIKE '%'||?1||'%' OR reference_no LIKE '%'||?1||'%') AND (?2='' OR transaction_date>=?2) AND (?3='' OR transaction_date<=?3) ORDER BY transaction_date DESC,created_at DESC,id DESC LIMIT ?4 OFFSET ?5")?;
    let rows = stmt.query_map(params![search, start, end, limit, offset], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, String>(4)?,
        ))
    })?;
    let mut result = Vec::new();
    for row in rows {
        let (id, reference_no, transaction_date, description, created_at) = row?;
        let nested = entries(conn, &id)?;
        result.push(Journal {
            id,
            reference_no,
            transaction_date,
            description,
            created_at,
            entries: nested,
        });
    }
    Ok(result)
}
pub fn ledger(
    conn: &Connection,
    account_id: &str,
    end: &str,
    normal: &str,
    start: &str,
) -> Result<Vec<LedgerRow>, AppError> {
    let mut stmt=conn.prepare("SELECT j.id,j.reference_no,j.transaction_date,j.description,e.debit,e.credit FROM journal_entries e JOIN journals j ON j.id=e.journal_id WHERE e.account_id=?1 AND (?2='' OR j.transaction_date<=?2) ORDER BY j.transaction_date ASC,j.created_at ASC,j.id ASC,e.rowid ASC")?;
    let mut balance = 0_i64;
    let mut result = Vec::new();
    let rows = stmt.query_map(params![account_id, end], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, String>(2)?,
            r.get::<_, String>(3)?,
            r.get::<_, i64>(4)?,
            r.get::<_, i64>(5)?,
        ))
    })?;
    for row in rows {
        let (id, reference_no, transaction_date, description, debit, credit) = row?;
        let change = if normal == "DEBIT" {
            debit.checked_sub(credit)
        } else {
            credit.checked_sub(debit)
        }
        .ok_or_else(|| AppError::Validation("Saldo melampaui rentang i64".into()))?;
        balance = balance
            .checked_add(change)
            .ok_or_else(|| AppError::Validation("Saldo melampaui rentang i64".into()))?;
        if start.is_empty() || transaction_date.as_str() >= start {
            result.push(LedgerRow {
                journal_id: id,
                reference_no,
                transaction_date,
                description,
                debit,
                credit,
                running_balance: balance,
            });
        }
    }
    Ok(result)
}
/// Single SQL aggregation for both report types. For balance sheet use start="".
pub fn balances(conn: &Connection, start: &str, end: &str) -> Result<Vec<ReportRow>, AppError> {
    let mut stmt=conn.prepare("SELECT a.id,a.code,a.name,a.category,COALESCE(SUM(CASE WHEN a.normal_balance='DEBIT' THEN e.debit-e.credit ELSE e.credit-e.debit END),0) AS balance FROM accounts a LEFT JOIN journal_entries e ON e.account_id=a.id LEFT JOIN journals j ON j.id=e.journal_id AND (?1='' OR j.transaction_date>=?1) AND (?2='' OR j.transaction_date<=?2) WHERE j.id IS NOT NULL GROUP BY a.id,a.code,a.name,a.category ORDER BY a.code")?;
    // WHERE j.id excludes accounts with no journal activity in the chosen period.
    Ok(stmt
        .query_map(params![start, end], |r| {
            Ok(ReportRow {
                account_id: r.get(0)?,
                code: r.get(1)?,
                name: r.get(2)?,
                category: r.get(3)?,
                balance: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}
