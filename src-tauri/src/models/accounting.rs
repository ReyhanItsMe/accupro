use serde::{Deserialize, Serialize};
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Account {
    pub id: String,
    pub code: String,
    pub name: String,
    pub category: String,
    pub normal_balance: String,
    pub is_active: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAccountPayload {
    pub code: String,
    pub name: String,
    pub category: String,
    pub normal_balance: String,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct JournalEntry {
    pub id: String,
    pub journal_id: String,
    pub account_id: String,
    pub account_code: String,
    pub account_name: String,
    pub debit: i64,
    pub credit: i64,
    pub memo: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Journal {
    pub id: String,
    pub reference_no: String,
    pub transaction_date: String,
    pub description: String,
    pub created_at: String,
    pub entries: Vec<JournalEntry>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateEntryPayload {
    pub account_id: String,
    pub debit: i64,
    pub credit: i64,
    pub memo: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateJournalPayload {
    pub transaction_date: String,
    pub description: String,
    pub entries: Vec<CreateEntryPayload>,
}
#[derive(Debug, Clone, Default, Deserialize)]
pub struct JournalFilter {
    pub search: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}
#[derive(Debug, Clone, Deserialize)]
pub struct LedgerFilter {
    pub account_id: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LedgerRow {
    pub journal_id: String,
    pub reference_no: String,
    pub transaction_date: String,
    pub description: String,
    pub debit: i64,
    pub credit: i64,
    pub running_balance: i64,
}
