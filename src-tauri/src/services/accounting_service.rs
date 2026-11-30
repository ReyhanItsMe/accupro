use crate::{
    error::AppError,
    models::*,
    repositories::{account_repo, journal_repo},
};
use chrono::{Datelike, NaiveDate, Utc};
use rusqlite::Connection;
use uuid::Uuid;
const SAFE: i64 = 9_007_199_254_740_991;
fn date(s: &str) -> Result<(), AppError> {
    if s.len() != 10
        || NaiveDate::parse_from_str(s, "%Y-%m-%d")
            .map(|d| d.format("%Y-%m-%d").to_string() != s)
            .unwrap_or(true)
    {
        Err(AppError::Validation(
            "Tanggal harus valid dengan format YYYY-MM-DD.".into(),
        ))
    } else {
        Ok(())
    }
}
fn date_opt(s: &Option<String>) -> Result<&str, AppError> {
    if let Some(value) = s {
        date(value)?;
        Ok(value)
    } else {
        Ok("")
    }
}
fn range<'a>(
    start: &'a Option<String>,
    end: &'a Option<String>,
) -> Result<(&'a str, &'a str), AppError> {
    let a = date_opt(start)?;
    let b = date_opt(end)?;
    if !a.is_empty() && !b.is_empty() && a > b {
        return Err(AppError::Validation(
            "Tanggal awal lebih besar dari tanggal akhir.".into(),
        ));
    }
    Ok((a, b))
}
pub fn get_accounts(c: &Connection) -> Result<Vec<Account>, AppError> {
    account_repo::list(c)
}
pub fn create_account(c: &Connection, p: CreateAccountPayload) -> Result<Account, AppError> {
    let code = p.code.trim();
    let name = p.name.trim();
    let category = p.category.trim().to_uppercase();
    let normal = p.normal_balance.trim().to_uppercase();
    if code.is_empty()
        || code.len() > 16
        || !code.chars().all(|ch| ch.is_ascii_digit())
        || name.is_empty()
        || name.chars().count() > 120
        || !matches!(
            category.as_str(),
            "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE"
        )
        || !matches!(normal.as_str(), "DEBIT" | "CREDIT")
    {
        return Err(AppError::Validation(
            "Kode/nama/kategori/saldo normal akun tidak valid.".into(),
        ));
    }
    if account_repo::get_by_code(c, code)?.is_some() {
        return Err(AppError::Validation("Kode akun sudah digunakan.".into()));
    }
    let a = Account {
        id: Uuid::new_v4().to_string(),
        code: code.into(),
        name: name.into(),
        category,
        normal_balance: normal,
        is_active: true,
    };
    account_repo::create(c, &a)?;
    Ok(a)
}
pub fn create_journal(c: &Connection, p: CreateJournalPayload) -> Result<Journal, AppError> {
    date(&p.transaction_date)?;
    let description = p.description.trim();
    if description.is_empty()
        || description.chars().count() > 500
        || !(2..=100).contains(&p.entries.len())
    {
        return Err(AppError::Validation(
            "Jurnal memerlukan keterangan dan 2–100 baris akun.".into(),
        ));
    }
    let id = Uuid::new_v4().to_string();
    let mut debit_total = 0_i64;
    let mut credit_total = 0_i64;
    let mut entries = Vec::new();
    for e in p.entries {
        if e.debit < 0
            || e.credit < 0
            || (e.debit > 0) == (e.credit > 0)
            || e.debit > SAFE
            || e.credit > SAFE
            || e.memo.as_ref().is_some_and(|m| m.len() > 500)
        {
            return Err(AppError::Validation(
                "Baris harus debit ATAU kredit positif; memo/nominal terlalu besar.".into(),
            ));
        }
        let account = account_repo::get(c, &e.account_id)?
            .filter(|a| a.is_active)
            .ok_or_else(|| {
                AppError::NotFound(format!(
                    "Akun {} tidak aktif/tidak ditemukan.",
                    e.account_id
                ))
            })?;
        debit_total = debit_total
            .checked_add(e.debit)
            .filter(|v| *v <= SAFE)
            .ok_or_else(|| AppError::Validation("Total debit melampaui batas aman.".into()))?;
        credit_total = credit_total
            .checked_add(e.credit)
            .filter(|v| *v <= SAFE)
            .ok_or_else(|| AppError::Validation("Total kredit melampaui batas aman.".into()))?;
        entries.push(JournalEntry {
            id: Uuid::new_v4().to_string(),
            journal_id: id.clone(),
            account_id: account.id,
            account_code: account.code,
            account_name: account.name,
            debit: e.debit,
            credit: e.credit,
            memo: e.memo,
        });
    }
    if debit_total == 0 || debit_total != credit_total {
        return Err(AppError::Validation(
            "Jurnal tidak seimbang: total debit harus sama dengan kredit.".into(),
        ));
    }
    let journal = Journal {
        id: id.clone(),
        reference_no: format!("JRN-{}-{id}", p.transaction_date.replace('-', "")),
        transaction_date: p.transaction_date,
        description: description.into(),
        created_at: Utc::now().to_rfc3339(),
        entries,
    };
    journal_repo::insert(c, &journal)?;
    Ok(journal)
}
pub fn get_journals(c: &Connection, p: JournalFilter) -> Result<Vec<Journal>, AppError> {
    let (a, b) = range(&p.start_date, &p.end_date)?;
    let search = p.search.unwrap_or_default();
    if search.len() > 100 {
        return Err(AppError::Validation(
            "Pencarian maksimal 100 karakter.".into(),
        ));
    }
    let limit = p.limit.unwrap_or(100);
    let offset = p.offset.unwrap_or(0);
    if limit == 0 || limit > 500 || offset > 100_000 {
        return Err(AppError::Validation("Limit/offset tidak valid.".into()));
    }
    journal_repo::list(c, &search, a, b, limit, offset)
}
pub fn get_ledger(c: &Connection, p: LedgerFilter) -> Result<Vec<LedgerRow>, AppError> {
    let (a, b) = range(&p.start_date, &p.end_date)?;
    let account = account_repo::get(c, &p.account_id)?
        .ok_or_else(|| AppError::NotFound("Akun tidak ditemukan.".into()))?;
    journal_repo::ledger(c, &account.id, b, &account.normal_balance, a)
}
fn month_dates(s: &str) -> Result<(String, String), AppError> {
    if s.len() != 7 || s.as_bytes()[4] != b'-' {
        return Err(AppError::Validation("Bulan harus YYYY-MM.".into()));
    }
    let first = NaiveDate::parse_from_str(&format!("{s}-01"), "%Y-%m-%d")
        .map_err(|_| AppError::Validation("Bulan tidak valid.".into()))?;
    let next = if first.month() == 12 {
        NaiveDate::from_ymd_opt(first.year() + 1, 1, 1)
    } else {
        NaiveDate::from_ymd_opt(first.year(), first.month() + 1, 1)
    }
    .ok_or_else(|| AppError::Validation("Bulan tidak valid.".into()))?;
    Ok((
        first.to_string(),
        next.pred_opt()
            .ok_or_else(|| AppError::Validation("Bulan tidak valid.".into()))?
            .to_string(),
    ))
}
fn total(rows: &[ReportRow], category: &str) -> Result<i64, AppError> {
    rows.iter()
        .filter(|r| r.category == category)
        .try_fold(0_i64, |sum, r| {
            sum.checked_add(r.balance)
                .ok_or_else(|| AppError::Validation("Total laporan melampaui i64.".into()))
        })
}
pub fn get_dashboard_summary(c: &Connection, p: MonthFilter) -> Result<DashboardSummary, AppError> {
    let (start, end) = month_dates(&p.month)?;
    let all = journal_repo::balances(c, "", "")?;
    let cash_balance =
        all.iter()
            .filter(|r| r.code.starts_with("11"))
            .try_fold(0_i64, |sum, r| {
                sum.checked_add(r.balance)
                    .ok_or_else(|| AppError::Validation("Saldo kas melampaui i64.".into()))
            })?;
    let monthly = journal_repo::balances(c, &start, &end)?;
    let monthly_revenue = total(&monthly, "REVENUE")?;
    let monthly_expense = total(&monthly, "EXPENSE")?;
    let net_profit = monthly_revenue
        .checked_sub(monthly_expense)
        .ok_or_else(|| AppError::Validation("Laba bersih melampaui i64.".into()))?;
    Ok(DashboardSummary {
        cash_balance,
        monthly_revenue,
        monthly_expense,
        net_profit,
        recent_journals: journal_repo::list(c, "", "", "", 5, 0)?,
    })
}
pub fn get_financial_report(c: &Connection, p: ReportFilter) -> Result<FinancialReport, AppError> {
    let (start, end) = range(&p.start_date, &p.end_date)?;
    if !matches!(p.report_type.as_str(), "PROFIT_LOSS" | "BALANCE_SHEET") {
        return Err(AppError::Validation(
            "Jenis laporan harus PROFIT_LOSS atau BALANCE_SHEET.".into(),
        ));
    }
    let rows = journal_repo::balances(
        c,
        if p.report_type == "BALANCE_SHEET" {
            ""
        } else {
            start
        },
        end,
    )?;
    let revenue = total(&rows, "REVENUE")?;
    let expense = total(&rows, "EXPENSE")?;
    let net_profit = revenue
        .checked_sub(expense)
        .ok_or_else(|| AppError::Validation("Laba bersih melampaui i64.".into()))?;
    let assets = total(&rows, "ASSET")?;
    let liabilities = total(&rows, "LIABILITY")?;
    let equity = total(&rows, "EQUITY")?
        .checked_add(net_profit)
        .ok_or_else(|| AppError::Validation("Ekuitas melampaui i64.".into()))?;
    Ok(FinancialReport {
        report_type: p.report_type,
        start_date: p.start_date,
        end_date: p.end_date,
        rows,
        revenue,
        expense,
        net_profit,
        assets,
        liabilities,
        equity,
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    fn entry(id: &str, debit: i64, credit: i64) -> CreateEntryPayload {
        CreateEntryPayload {
            account_id: id.into(),
            debit,
            credit,
            memo: None,
        }
    }
    #[test]
    fn balanced_unbalanced_reports_and_ledger() {
        let c = db::in_memory().unwrap();
        let accounts = get_accounts(&c).unwrap();
        assert_eq!(accounts.len(), 8);
        let cash = accounts.iter().find(|a| a.code == "1101").unwrap();
        let income = accounts.iter().find(|a| a.code == "4101").unwrap();
        let payload = CreateJournalPayload {
            transaction_date: "2026-11-30".into(),
            description: "Pendapatan".into(),
            entries: vec![entry(&cash.id, 1000, 0), entry(&income.id, 0, 1000)],
        };
        let mut bad = payload.clone();
        bad.entries[1].credit = 999;
        assert!(create_journal(&c, bad).is_err());
        assert!(
            get_journals(&c, JournalFilter::default())
                .unwrap()
                .is_empty()
        );
        create_journal(&c, payload).unwrap();
        let d = get_dashboard_summary(
            &c,
            MonthFilter {
                month: "2026-11".into(),
            },
        )
        .unwrap();
        assert_eq!(
            (d.cash_balance, d.monthly_revenue, d.net_profit),
            (1000, 1000, 1000)
        );
        let r = get_financial_report(
            &c,
            ReportFilter {
                report_type: "PROFIT_LOSS".into(),
                start_date: Some("2026-11-01".into()),
                end_date: Some("2026-11-30".into()),
            },
        )
        .unwrap();
        assert_eq!((r.revenue, r.expense), (1000, 0));
        let ledger = get_ledger(
            &c,
            LedgerFilter {
                account_id: cash.id.clone(),
                start_date: None,
                end_date: None,
            },
        )
        .unwrap();
        assert_eq!(ledger[0].running_balance, 1000);
    }
}
