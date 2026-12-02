package handlers

import (
	"accupro/backend/internal/db"
	"accupro/backend/internal/models"
	"accupro/backend/internal/repositories"
	"accupro/backend/internal/services"
	"crypto/ed25519"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

type Engine struct {
	Store            *db.Store
	Device           string
	Public           ed25519.PublicKey
	Session          services.Session
	MigrationPending bool // legacy SQLCipher found; no financial reads until authenticated portable import
}

func New(dir, device string, key []byte, public string) (*Engine, error) {
	pub, e := services.PublicKey(public)
	if e != nil {
		return nil, e
	}
	store, e := db.New(dir, key)
	if e != nil {
		return nil, e
	}
	return &Engine{Store: store, Device: device, Public: pub}, nil
}

// Called at native startup after scanning the private app-data directory.
func (a *Engine) RequireLegacyImport(found bool) error {
	if !found {
		return nil
	}
	var done int
	err := a.Store.DB.QueryRow("SELECT complete FROM migration_state WHERE id=1").Scan(&done)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	a.MigrationPending = done != 1
	return nil
}
func payload(raw json.RawMessage) json.RawMessage {
	var outer map[string]json.RawMessage
	if json.Unmarshal(raw, &outer) == nil && outer["payload"] != nil {
		return outer["payload"]
	}
	if raw == nil {
		return []byte("{}")
	}
	return raw
}
func decode(raw json.RawMessage, out any) error {
	if err := json.Unmarshal(payload(raw), out); err != nil {
		return fmt.Errorf("invalid command payload: %w", err)
	}
	return nil
}
func (a *Engine) Invoke(cmd string, raw []byte) ([]byte, error) {
	v, e := a.Store.WithLock(func() (any, error) { return a.dispatch(cmd, json.RawMessage(raw), a.Store.DB) }, a.mutates(cmd))
	if e != nil {
		return nil, e
	}
	return json.Marshal(v)
}
func (a *Engine) mutates(cmd string) bool {
	// Every licensed read updates the anti-rollback clock in SQLite. Persist it
	// before returning, not only on writes, or a process restart could rewind it.
	return cmd != "get_device_id"
}
func (a *Engine) dispatch(cmd string, raw json.RawMessage, c *sql.DB) (any, error) {
	if a.MigrationPending {
		switch cmd {
		case "get_device_id", "get_license_status", "activate_license", "clear_license", "get_migration_status", "get_security_status", "unlock_pin", "import_portable_database", "lock_app":
		default:
			return nil, errors.New("LEGACY_MIGRATION_REQUIRED: impor backup portabel v0.20 sebelum memakai pembukuan")
		}
	}
	if cmd != "get_device_id" && cmd != "get_migration_status" && cmd != "get_license_status" && cmd != "activate_license" && cmd != "clear_license" {
		if e := services.RequireLicense(c, a.Device, a.Public); e != nil {
			return nil, e
		}
		switch cmd {
		case "get_security_status", "setup_pin", "unlock_pin", "reset_pin", "change_pin", "disable_pin", "lock_app", "set_biometric_enabled", "unlock_biometric", "set_external_picker_active":
		default:
			if e := services.RequireUnlocked(c, &a.Session); e != nil {
				return nil, e
			}
		}
	}
	switch cmd {
	case "get_device_id", "get_migration_status", "get_license_status", "activate_license", "clear_license", "get_security_status", "setup_pin", "unlock_pin", "reset_pin", "change_pin", "disable_pin", "lock_app", "set_biometric_enabled", "unlock_biometric", "set_external_picker_active":
	default:
		if e := services.PurgeExpiredTrash(c); e != nil {
			return nil, e
		}
	}
	switch cmd {
	case "get_device_id":
		return map[string]string{"device_id": a.Device}, nil
	case "get_migration_status":
		return map[string]bool{"required": a.MigrationPending}, nil
	case "get_license_status":
		return services.LicenseStatus(c, a.Device, a.Public, time.Now().Unix())
	case "activate_license":
		var p struct {
			Token string `json:"license_token"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		v, e := services.Activate(c, a.Device, p.Token, a.Public)
		if e == nil {
			a.Session.Unlocked = false
		}
		return v, e
	case "clear_license":
		a.Session.Unlocked = false
		return services.Clear(c, a.Device, a.Public)
	case "get_security_status":
		return services.SecurityStatus(c, &a.Session)
	case "setup_pin":
		var p struct {
			Pin string `json:"pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.SetupPIN(c, &a.Session, p.Pin)
	case "unlock_pin":
		var p struct {
			Pin string `json:"pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.UnlockPIN(c, &a.Session, p.Pin)
	case "reset_pin":
		var p struct {
			Code string `json:"recovery_code"`
			New  string `json:"new_pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.ResetPIN(c, &a.Session, p.Code, p.New)
	case "change_pin":
		var p struct {
			Old string `json:"old_pin"`
			New string `json:"new_pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.ChangePIN(c, &a.Session, p.Old, p.New)
	case "disable_pin":
		var p struct {
			Pin string `json:"pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.DisablePIN(c, &a.Session, p.Pin)
	case "lock_app":
		a.Session.Unlocked = false
		return services.SecurityStatus(c, &a.Session)
	case "set_external_picker_active":
		return nil, nil
	case "set_biometric_enabled", "unlock_biometric":
		return nil, errors.New("BIOMETRIC_UNAVAILABLE: biometric authentication must go through the Android BiometricPrompt")
	case "get_fiscal_settings":
		return services.GetFiscalSettings(c)
	case "set_fiscal_start_month":
		var p struct {
			StartMonth int `json:"start_month"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.SetFiscalStartMonth(c, p.StartMonth)
	case "get_opening_balance":
		var p struct {
			FiscalYear int `json:"fiscal_year"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.GetOpeningBalance(c, p.FiscalYear)
	case "save_opening_balance_draft":
		var p struct {
			FiscalYear int                            `json:"fiscal_year"`
			Lines      []services.OpeningBalanceInput `json:"lines"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.SaveOpeningBalanceDraft(c, p.FiscalYear, p.Lines)
	case "preview_opening_balance":
		var p struct {
			FiscalYear int `json:"fiscal_year"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.PreviewOpeningBalance(c, p.FiscalYear)
	case "post_opening_balance":
		var p struct {
			FiscalYear  int    `json:"fiscal_year"`
			Fingerprint string `json:"fingerprint"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.PostOpeningBalance(c, p.FiscalYear, p.Fingerprint)
	case "get_accounts":
		return services.Accounts(c)
	case "get_account_groups":
		return services.AccountGroups(c)
	case "update_account":
		var p struct {
			ID     string `json:"id"`
			Name   string `json:"name"`
			Active bool   `json:"is_active"`
			Group  string `json:"group"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.UpdateAccount(c, p.ID, p.Name, p.Active, p.Group)
	case "get_fixed_assets":
		return services.FixedAssets(c)
	case "create_fixed_asset":
		var p struct {
			Name      string `json:"name"`
			Date      string `json:"acquired_date"`
			Method    string `json:"method"`
			AssetID   string `json:"asset_account_id"`
			AccumID   string `json:"accum_account_id"`
			ExpenseID string `json:"expense_account_id"`
			CashID    string `json:"cash_account_id"`
			Key       string `json:"idempotency_key"`
			Cost      int64  `json:"cost"`
			Salvage   int64  `json:"salvage"`
			Life      int    `json:"life_months"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.CreateFixedAsset(c, p.Name, p.Date, p.Method, p.AssetID, p.AccumID, p.ExpenseID, p.CashID, p.Key, p.Cost, p.Salvage, p.Life)
	case "preview_depreciation", "post_depreciation":
		var p struct {
			ID          string `json:"asset_id"`
			Month       string `json:"month"`
			Fingerprint string `json:"fingerprint"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "preview_depreciation" {
			return services.PreviewDepreciation(c, p.ID, p.Month)
		}
		return services.PostDepreciation(c, p.ID, p.Month, p.Fingerprint)
	case "create_inventory_item":
		var p struct {
			SKU         string `json:"sku"`
			Name        string `json:"name"`
			Method      string `json:"method"`
			InventoryID string `json:"inventory_account_id"`
			COGSID      string `json:"cogs_account_id"`
			RevenueID   string `json:"revenue_account_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.CreateInventoryItem(c, p.SKU, p.Name, p.Method, p.InventoryID, p.COGSID, p.RevenueID)
	case "get_inventory_items":
		return services.InventoryItems(c)
	case "post_inventory_movement":
		var p struct {
			ID        string `json:"item_id"`
			Kind      string `json:"kind"`
			Date      string `json:"transaction_date"`
			CashID    string `json:"cash_account_id"`
			Key       string `json:"idempotency_key"`
			Qty       int64  `json:"quantity"`
			UnitPrice int64  `json:"unit_price"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.PostInventory(c, p.ID, p.Kind, p.Date, p.CashID, p.Key, p.Qty, p.UnitPrice)
	case "get_umkm_settings":
		return services.UMKMSettings(c)
	case "save_tax_business":
		var p services.TaxBusiness
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return map[string]bool{"saved": true}, services.SaveTaxBusiness(c, p)
	case "preview_umkm", "post_umkm":
		var p struct {
			Month       string `json:"month"`
			Turnover    int64  `json:"turnover"`
			Date        string `json:"transaction_date"`
			ExpenseID   string `json:"expense_account_id"`
			LiabilityID string `json:"liability_account_id"`
			Key         string `json:"idempotency_key"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "preview_umkm" {
			return services.PreviewUMKM(c, p.Month, p.Turnover)
		}
		return services.PostUMKM(c, p.Month, p.Turnover, p.Date, p.ExpenseID, p.LiabilityID, p.Key)
	case "get_umkm_history":
		return services.UMKMHistory(c)
	case "set_employee_tax_profile":
		var p struct {
			EmployeeID         string `json:"employee_id"`
			TaxYear            int    `json:"tax_year"`
			PTKP               string `json:"ptkp"`
			StartMonth         int    `json:"start_month"`
			EndMonth           int    `json:"end_month"`
			TaxSubjectFullYear *bool  `json:"tax_subject_full_year"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		fullYear := true
		if p.TaxSubjectFullYear != nil {
			fullYear = *p.TaxSubjectFullYear
		}
		return map[string]bool{"saved": true}, services.SetEmployeeTaxYearProfile(c, p.EmployeeID, p.TaxYear, p.PTKP, p.StartMonth, p.EndMonth, fullYear)
	case "get_employee_tax_profiles":
		var p struct {
			TaxYear int `json:"tax_year"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.EmployeeTaxProfiles(c, p.TaxYear)
	case "preview_payroll_tax", "post_payroll_auto":
		var p struct {
			EmployeeID  string `json:"employee_id"`
			Month       string `json:"month"`
			Date        string `json:"paid_date"`
			ExpenseID   string `json:"expense_account_id"`
			CashID      string `json:"cash_account_id"`
			TaxID       string `json:"tax_account_id"`
			DeductionID string `json:"deduction_account_id"`
			RefundID    string `json:"refund_account_id"`
			Key         string `json:"idempotency_key"`
			Base        int64  `json:"base_salary"`
			Allowance   int64  `json:"allowance"`
			Deduction   int64  `json:"other_deduction"`
			Pension     int64  `json:"pension"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "preview_payroll_tax" {
			return services.PreviewPayrollTax(c, p.EmployeeID, p.Month, p.Base, p.Allowance, p.Pension)
		}
		return services.PostPayrollAutomatic(c, p.EmployeeID, p.Month, p.Date, p.ExpenseID, p.CashID, p.TaxID, p.DeductionID, p.RefundID, p.Key, p.Base, p.Allowance, p.Deduction, p.Pension)
	case "add_employee":
		var p struct {
			Name string `json:"name"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.AddEmployee(c, p.Name)
	case "get_employees":
		return services.Employees(c)
	case "get_payroll_history":
		return services.PayrollHistory(c)
	case "post_payroll":
		var p struct {
			EmployeeID  string `json:"employee_id"`
			Month       string `json:"month"`
			Date        string `json:"paid_date"`
			ExpenseID   string `json:"expense_account_id"`
			CashID      string `json:"cash_account_id"`
			TaxID       string `json:"tax_account_id"`
			DeductionID string `json:"deduction_account_id"`
			Key         string `json:"idempotency_key"`
			Base        int64  `json:"base_salary"`
			Allowance   int64  `json:"allowance"`
			Deduction   int64  `json:"other_deduction"`
			Tax         int64  `json:"pph21_manual"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.PostPayroll(c, p.EmployeeID, p.Month, p.Date, p.ExpenseID, p.CashID, p.TaxID, p.DeductionID, p.Key, p.Base, p.Allowance, p.Deduction, p.Tax)
	case "preview_bank_reconciliation", "post_bank_reconciliation":
		var p struct {
			AsOf        string `json:"as_of"`
			Statement   int64  `json:"statement_balance"`
			Fingerprint string `json:"fingerprint"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "preview_bank_reconciliation" {
			return services.PreviewBank(c, p.AsOf, p.Statement)
		}
		return services.PostBank(c, p.AsOf, p.Statement, p.Fingerprint)
	case "clear_bank_entry":
		var p struct {
			EntryID string `json:"entry_id"`
			Date    string `json:"cleared_date"`
			Cleared bool   `json:"cleared"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.ClearBank(c, p.EntryID, p.Date, p.Cleared)
	case "get_bank_reconciliations":
		return services.BankReconciliations(c)
	case "get_petty_cash_events":
		return services.PettyCashEvents(c)
	case "post_petty_cash":
		var p struct {
			Kind        string `json:"kind"`
			Date        string `json:"transaction_date"`
			Description string `json:"description"`
			SourceID    string `json:"source_account_id"`
			ExpenseID   string `json:"expense_account_id"`
			Key         string `json:"idempotency_key"`
			Amount      int64  `json:"amount"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.PostPetty(c, p.Kind, p.Date, p.Description, p.SourceID, p.ExpenseID, p.Key, p.Amount)
	case "create_open_item":
		var p struct {
			Kind         string `json:"kind"`
			Party        string `json:"party"`
			Date         string `json:"transaction_date"`
			Due          string `json:"due_date"`
			Description  string `json:"description"`
			RecognizedID string `json:"recognized_account_id"`
			Key          string `json:"idempotency_key"`
			Amount       int64  `json:"amount"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.CreateOpenItem(c, p.Kind, p.Party, p.Date, p.Due, p.Description, p.RecognizedID, p.Key, p.Amount)
	case "pay_open_item":
		var p struct {
			ID     string `json:"id"`
			Date   string `json:"transaction_date"`
			CashID string `json:"cash_account_id"`
			Key    string `json:"idempotency_key"`
			Amount int64  `json:"amount"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.PayOpenItem(c, p.ID, p.Date, p.CashID, p.Key, p.Amount)
	case "get_open_items":
		var p struct {
			Kind string `json:"kind"`
			AsOf string `json:"as_of"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.ListOpenItems(c, p.Kind, p.AsOf)
	case "set_budget":
		var p struct {
			Month     string `json:"month"`
			AccountID string `json:"account_id"`
			Amount    int64  `json:"amount"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.SetBudget(c, p.Month, p.AccountID, p.Amount)
	case "get_budgets", "get_ratios":
		var p struct {
			Month string `json:"month"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "get_budgets" {
			return services.Budgets(c, p.Month)
		}
		return services.FinancialRatios(c, p.Month)
	case "get_equity_statement":
		var p struct {
			Start string `json:"start_date"`
			End   string `json:"end_date"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.EquityChanges(c, p.Start, p.End)
	case "get_trial_balance":
		var p struct {
			End   string `json:"end_date"`
			Stage string `json:"stage"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.Trial(c, p.End, p.Stage)
	case "preview_period_close", "post_period_close":
		var p struct {
			Period      string `json:"period"`
			EquityID    string `json:"equity_account_id"`
			Fingerprint string `json:"fingerprint"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "preview_period_close" {
			return services.PreviewClose(c, p.Period, p.EquityID)
		}
		return services.PostClose(c, p.Period, p.EquityID, p.Fingerprint)
	case "preview_adjustment", "post_adjustment":
		var p struct {
			Date        string               `json:"transaction_date"`
			Description string               `json:"description"`
			Key         string               `json:"idempotency_key"`
			Fingerprint string               `json:"fingerprint"`
			Entries     []models.CreateEntry `json:"entries"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if cmd == "preview_adjustment" {
			return services.PreviewAdjustment(c, p.Date, p.Description, p.Entries)
		}
		return services.PostAdjustment(c, p.Date, p.Description, p.Key, p.Fingerprint, p.Entries)
	case "create_account":
		var p models.Account
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.CreateAccount(c, p)
	case "create_journal":
		var p struct {
			Date        string               `json:"transaction_date"`
			Description string               `json:"description"`
			Entries     []models.CreateEntry `json:"entries"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.CreateJournal(c, p.Date, p.Description, p.Entries)
	case "get_journals":
		var p struct {
			Search string `json:"search"`
			Start  string `json:"start_date"`
			End    string `json:"end_date"`
			Limit  int    `json:"limit"`
			Offset int    `json:"offset"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if p.Limit == 0 {
			p.Limit = 100
		}
		return services.Journals(c, p.Search, p.Start, p.End, p.Limit, p.Offset)
	case "get_ledger":
		var p struct {
			ID    string `json:"account_id"`
			Start string `json:"start_date"`
			End   string `json:"end_date"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.Ledger(c, p.ID, p.Start, p.End)
	case "get_dashboard_summary":
		var p struct {
			Month string `json:"month"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.Dashboard(c, p.Month)
	case "get_financial_report":
		var p struct {
			Type  string `json:"report_type"`
			Start string `json:"start_date"`
			End   string `json:"end_date"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.Report(c, p.Type, p.Start, p.End)
	case "get_all_settings":
		return repositories.Settings(c)
	case "set_setting":
		var p struct {
			Key   string `json:"key"`
			Value string `json:"value"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if !regexp.MustCompile(`^[a-zA-Z0-9._-]{1,128}$`).MatchString(p.Key) || strings.HasPrefix(p.Key, "fiscal.") || len(p.Value) > 65536 {
			return nil, errors.New("invalid settings")
		}
		_, e := c.Exec("INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", p.Key, p.Value)
		return nil, e
	case "get_trash":
		return services.ListTrash(c)
	case "get_trash_settings":
		return services.GetTrashSettings(c)
	case "set_trash_retention":
		var p struct {
			Days int `json:"retention_days"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.SetTrashRetention(c, p.Days)
	case "trash_record":
		var p struct {
			RecordType string `json:"record_type"`
			RecordID   string `json:"record_id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return services.MoveToTrash(c, p.RecordType, p.RecordID)
	case "restore_trash":
		var p struct {
			ID string `json:"id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return map[string]bool{"restored": true}, services.RestoreTrash(c, p.ID)
	case "delete_trash_item":
		var p struct {
			ID string `json:"id"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		return map[string]bool{"deleted": true}, services.DeleteTrashItem(c, p.ID)
	case "empty_trash":
		count, e := services.EmptyTrash(c)
		return map[string]int{"deleted_count": count}, e
	case "get_storage_info":
		files, e := services.ListBackup(a.Store.Dir())
		if e != nil {
			return nil, e
		}
		info, e := os.Stat(filepath.Join(a.Store.Dir(), "accupro-go-v21.enc"))
		var size int64
		if e == nil {
			size = info.Size()
		} else if !os.IsNotExist(e) {
			return nil, e
		}
		return map[string]any{"db_size_bytes": size, "backup_directory": services.BackupDir(a.Store.Dir()), "backups": files}, nil
	case "backup_database":
		return services.SaveBackup(c, a.Store.Dir(), a.Store.Key())
	case "restore_database":
		var p struct {
			Name string `json:"backup_filename"`
			Pin  string `json:"pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if e := a.confirm(c, p.Pin); e != nil {
			return nil, e
		}
		if e := services.RestoreBackup(c, a.Store.Dir(), p.Name, a.Store.Key()); e != nil {
			return nil, e
		}
		a.Session.Unlocked = false
		return nil, nil
	case "export_portable_database":
		return services.PortableExportData(c)
	case "import_portable_database":
		var p struct {
			Data string `json:"encrypted_data"`
			Code string `json:"recovery_code"`
			Pin  string `json:"pin"`
		}
		if e := decode(raw, &p); e != nil {
			return nil, e
		}
		if e := a.confirm(c, p.Pin); e != nil {
			return nil, e
		}
		if e := services.PortableImportData(c, a.Store.Dir(), a.Store.Key(), p.Data, p.Code); e != nil {
			return nil, e
		}
		if a.MigrationPending {
			if _, e := c.Exec("INSERT INTO migration_state(id,complete) VALUES(1,1) ON CONFLICT(id) DO UPDATE SET complete=1"); e != nil {
				return nil, e
			}
			a.MigrationPending = false
		}
		a.Session.Unlocked = false
		return nil, nil
	default:
		return nil, fmt.Errorf("unknown command: %s", strings.TrimSpace(cmd))
	}
}
func (a *Engine) confirm(c *sql.DB, pin string) error {
	if e := services.RequireUnlocked(c, &a.Session); e != nil {
		return e
	}
	status, e := services.SecurityStatus(c, &a.Session)
	if e != nil {
		return e
	}
	if status.Configured {
		_, e = services.UnlockPIN(c, &a.Session, pin)
	}
	return e
}

// These entrypoints must only be called by the app's Android BiometricPrompt
// success callback; they are intentionally absent from the public invoke dispatcher.
func (a *Engine) NativeBiometricSet(pin string, enabled bool) error {
	_, err := a.Store.WithLock(func() (any, error) {
		c := a.Store.DB
		if e := services.RequireLicense(c, a.Device, a.Public); e != nil {
			return nil, e
		}
		if _, e := services.UnlockPIN(c, &a.Session, pin); e != nil {
			return nil, e
		}
		return services.Biometrics(c, &a.Session, enabled)
	}, true)
	return err
}
func (a *Engine) NativeBiometricUnlock() error {
	_, err := a.Store.WithLock(func() (any, error) {
		c := a.Store.DB
		if e := services.RequireLicense(c, a.Device, a.Public); e != nil {
			return nil, e
		}
		st, e := services.SecurityStatus(c, &a.Session)
		if e != nil {
			return nil, e
		}
		if !st.Configured || !st.BiometricEnabled {
			return nil, errors.New("BIOMETRIC_DISABLED")
		}
		a.Session.Unlocked = true
		return services.SecurityStatus(c, &a.Session)
	}, true)
	return err
}
