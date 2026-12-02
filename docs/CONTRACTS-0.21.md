> Arsip historis. Runtime lama dihapus dari 0.23.0; lihat README.md, CHANGELOG.md, dan RELEASE_STATUS_0.25.0.md untuk status terbaru.

# Command contract audit (v0.20 Rust → v0.21 Go preview)

All calls use `callBackend(name,payload)` from frozen UI; legacy module `tauriBridge.js` forwards these calls to the new independent `capacitorBridge.js`, which wraps payload as `{payload: ...}`. Go dispatcher unwraps it. Native Capacitor calls `AccuProNative.invoke({cmd,args: JSON.stringify({payload})})`, returning JSON through `{result: string}`. Dev HTTP calls `POST /api/invoke` with `{cmd,args:{payload}}` on loopback `127.0.0.1:8080`. All Rust reference models were inspected in `src-tauri/src/models/*.rs` and both adapters.

| command | input payload | result shape |
|---|---|---|
| get_device_id | `{}` | `{device_id}` |
| get_migration_status (v0.22) | `{}` | `{required: boolean}`; true if an old SQLCipher database is detected and portable import is not yet completed |
| get_license_status | `{}` | `{status,license_id,device_id,expires_at,days_remaining,is_expiring_soon}` |
| activate_license | `{license_token}` | LicenseStatus |
| clear_license | `{}` | LicenseStatus |
| get_security_status | `{}` | `{configured,unlocked,biometric_enabled,retry_after_seconds}` |
| setup_pin | `{pin}` | `{status:SecurityStatus,recovery_code}` |
| unlock_pin | `{pin}` | SecurityStatus |
| reset_pin | `{recovery_code,new_pin}` | SecurityStatus |
| change_pin | `{old_pin,new_pin}` | SecurityStatus |
| disable_pin | `{pin}` | SecurityStatus |
| lock_app | `{}` | SecurityStatus |
| set_biometric_enabled | `{pin,enabled}` | SecurityStatus; native plugin verifies OS prompt on enable |
| unlock_biometric | `{}` | SecurityStatus; native OS prompt |
| set_external_picker_active | `{enabled}` | null |
| get_accounts | `{}` | Account[] `{id,code,name,category,normal_balance,is_active}` |
| create_account | `{code,name,category,normal_balance}` | Account |
| create_journal | `{transaction_date,description,entries:[{account_id,debit,credit,memo?}]}` | Journal `{id,reference_no,transaction_date,description,created_at,entries:[JournalEntry]}` |
| get_journals | `{search?,start_date?,end_date?,limit?,offset?}` | Journal[] |
| get_ledger | `{account_id,start_date?,end_date?}` | LedgerRow[] `{journal_id,reference_no,transaction_date,description,debit,credit,running_balance}` |
| get_dashboard_summary | `{month}` | `{cash_balance,monthly_revenue,monthly_expense,net_profit,recent_journals}` |
| get_financial_report | `{report_type,start_date?,end_date?}` | `{report_type,start_date,end_date,rows:[{account_id,code,name,category,balance}],revenue,expense,net_profit,assets,liabilities,equity}` |
| get_all_settings | `{}` | map of string → string |
| set_setting | `{key,value}` | null |
| get_storage_info | `{}` | `{db_size_bytes,backup_directory,backups}` |
| backup_database | `{}` | backup filename string |
| restore_database | `{backup_filename,pin?}` | null |
| export_portable_database | `{}` | `{filename,recovery_code,encrypted_data}` |
| import_portable_database | `{encrypted_data,recovery_code,pin?}` | null |

**Caveats:** The v0.20 frozen UI still has direct Tauri-specific calls (`@tauri-apps/plugin-opener`, `tauri-plugin-android-fs-api`) outside `tauriBridge.js`. Removing these packages violates the frontend freeze; a narrow bridge shim attempts compatibility, but no Android APK build/device test has proved SAF/biometric functionality. Go `modernc.org/sqlite` cannot open SQLCipher database files: only the v0.20 recovery-code-encrypted *portable financial* backup can migrate accounting rows. Browser localStorage is outside this contract and remains plaintext. The old APK's package name differs; reinstall/update is not automatic. No silent data migration or key re-use is claimed.
