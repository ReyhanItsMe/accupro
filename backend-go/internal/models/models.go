package models

// Legacy JSON contract retained for portable imports. Amounts/timestamps remain int64.
type Account struct {
	ID            string `json:"id"`
	Code          string `json:"code"`
	Name          string `json:"name"`
	Category      string `json:"category"`
	NormalBalance string `json:"normal_balance"`
	IsActive      bool   `json:"is_active"`
}
type JournalEntry struct {
	ID          string  `json:"id"`
	JournalID   string  `json:"journal_id"`
	AccountID   string  `json:"account_id"`
	AccountCode string  `json:"account_code"`
	AccountName string  `json:"account_name"`
	Debit       int64   `json:"debit"`
	Credit      int64   `json:"credit"`
	Memo        *string `json:"memo"`
}
type Journal struct {
	ID              string         `json:"id"`
	ReferenceNo     string         `json:"reference_no"`
	TransactionDate string         `json:"transaction_date"`
	Description     string         `json:"description"`
	CreatedAt       string         `json:"created_at"`
	Entries         []JournalEntry `json:"entries"`
	Kind            string         `json:"kind,omitempty"`
}
type CreateEntry struct {
	AccountID string  `json:"account_id"`
	Debit     int64   `json:"debit"`
	Credit    int64   `json:"credit"`
	Memo      *string `json:"memo"`
}
type SecurityStatus struct {
	Configured        bool  `json:"configured"`
	Unlocked          bool  `json:"unlocked"`
	BiometricEnabled  bool  `json:"biometric_enabled"`
	RetryAfterSeconds int64 `json:"retry_after_seconds"`
}
type LedgerRow struct {
	JournalID       string `json:"journal_id"`
	ReferenceNo     string `json:"reference_no"`
	TransactionDate string `json:"transaction_date"`
	Description     string `json:"description"`
	Debit           int64  `json:"debit"`
	Credit          int64  `json:"credit"`
	RunningBalance  int64  `json:"running_balance"`
}
type ReportRow struct {
	AccountID string `json:"account_id"`
	Code      string `json:"code"`
	Name      string `json:"name"`
	Category  string `json:"category"`
	Balance   int64  `json:"balance"`
}
type DashboardSummary struct {
	CashBalance    int64     `json:"cash_balance"`
	MonthlyRevenue int64     `json:"monthly_revenue"`
	MonthlyExpense int64     `json:"monthly_expense"`
	NetProfit      int64     `json:"net_profit"`
	RecentJournals []Journal `json:"recent_journals"`
}
type FinancialReport struct {
	ReportType  string      `json:"report_type"`
	StartDate   *string     `json:"start_date"`
	EndDate     *string     `json:"end_date"`
	Rows        []ReportRow `json:"rows"`
	Revenue     int64       `json:"revenue"`
	Expense     int64       `json:"expense"`
	NetProfit   int64       `json:"net_profit"`
	Assets      int64       `json:"assets"`
	Liabilities int64       `json:"liabilities"`
	Equity      int64       `json:"equity"`
}
