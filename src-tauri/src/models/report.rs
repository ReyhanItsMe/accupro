use super::Journal;
use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Deserialize)]
pub struct MonthFilter {
    pub month: String,
}
#[derive(Debug, Clone, Deserialize)]
pub struct ReportFilter {
    pub report_type: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DashboardSummary {
    pub cash_balance: i64,
    pub monthly_revenue: i64,
    pub monthly_expense: i64,
    pub net_profit: i64,
    pub recent_journals: Vec<Journal>,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ReportRow {
    pub account_id: String,
    pub code: String,
    pub name: String,
    pub category: String,
    pub balance: i64,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FinancialReport {
    pub report_type: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub rows: Vec<ReportRow>,
    pub revenue: i64,
    pub expense: i64,
    pub net_profit: i64,
    pub assets: i64,
    pub liabilities: i64,
    pub equity: i64,
}
