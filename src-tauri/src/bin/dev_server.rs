//! Local-only Termux adapter. `cargo run --features dev-server --bin dev_server`.
use accupro_lib::{
    db,
    error::AppError,
    models::*,
    services::{
        accounting_service as accounting, license_service as license, storage_service as storage,
    },
};
use rusqlite::Connection;
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::{env, io::Read, path::PathBuf};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};
const MAX_BODY: u64 = 256 * 1024;
const BIND: &str = "127.0.0.1:3030";
fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("constant header")
}
fn respond(request: Request, status: u16, body: Value) {
    let response = Response::from_string(body.to_string())
        .with_status_code(StatusCode(status))
        .with_header(header("Content-Type", "application/json; charset=utf-8"))
        .with_header(header("Access-Control-Allow-Origin", "*"))
        .with_header(header("Access-Control-Allow-Methods", "POST, OPTIONS, GET"))
        .with_header(header("Access-Control-Allow-Headers", "Content-Type"))
        .with_header(header("Cache-Control", "no-store"));
    if let Err(e) = request.respond(response) {
        eprintln!("HTTP response: {e}");
    }
}
fn from_json<T: DeserializeOwned>(v: &Value) -> Result<T, (u16, String, String)> {
    serde_json::from_value(v.clone()).map_err(|e| {
        (
            400,
            "VALIDATION_ERROR".into(),
            format!("Payload tidak valid: {e}"),
        )
    })
}
fn convert<T: Serialize>(v: Result<T, AppError>) -> Result<Value, (u16, String, String)> {
    v.map(|row| serde_json::to_value(row).expect("serializable model"))
        .map_err(|e| {
            let status = match &e {
                AppError::Validation(_) => 400,
                AppError::License(_) => 403,
                AppError::NotFound(_) => 404,
                _ => 500,
            };
            (status, e.code().into(), e.to_string())
        })
}
fn dispatch(
    cmd: &str,
    args: &Value,
    c: &mut Connection,
    path: &PathBuf,
    device: &str,
) -> Result<Value, (u16, String, String)> {
    let p = args.get("payload").unwrap_or(args);
    if !matches!(
        cmd,
        "get_device_id" | "get_license_status" | "activate_license" | "clear_license"
    ) {
        convert(license::require_active(c, device))?;
    }
    match cmd {
        "get_device_id" => Ok(json!({"device_id":device})),
        "get_license_status" => convert(license::get_status(c, device)),
        "activate_license" => convert(license::activate(
            c,
            device,
            &from_json::<ActivateLicensePayload>(p)?.license_token,
        )),
        "clear_license" => convert(license::clear(c, device)),
        "get_accounts" => convert(accounting::get_accounts(c)),
        "create_account" => convert(accounting::create_account(
            c,
            from_json::<CreateAccountPayload>(p)?,
        )),
        "create_journal" => convert(accounting::create_journal(
            c,
            from_json::<CreateJournalPayload>(p)?,
        )),
        "get_journals" => convert(accounting::get_journals(c, from_json::<JournalFilter>(p)?)),
        "get_ledger" => convert(accounting::get_ledger(c, from_json::<LedgerFilter>(p)?)),
        "get_dashboard_summary" => convert(accounting::get_dashboard_summary(
            c,
            from_json::<MonthFilter>(p)?,
        )),
        "get_financial_report" => convert(accounting::get_financial_report(
            c,
            from_json::<ReportFilter>(p)?,
        )),
        "get_all_settings" => convert(storage::get_all_settings(c)),
        "set_setting" => {
            let p = from_json::<SetSettingPayload>(p)?;
            convert(storage::set_setting(c, &p.key, &p.value))
        }
        "get_storage_info" => convert(storage::get_storage_info(c, path)),
        "backup_database" => convert(storage::backup_database(c, path)),
        "restore_database" => {
            let p = from_json::<RestorePayload>(p)?;
            convert(storage::restore_database(c, path, &p.backup_filename))
        }
        _ => Err((
            404,
            "NOT_FOUND".into(),
            "Perintah backend tidak tersedia.".into(),
        )),
    }
}
fn handle(mut req: Request, c: &mut Connection, path: &PathBuf, device: &str) {
    let origin = req
        .headers()
        .iter()
        .find(|h| h.field.equiv("Origin"))
        .map(|h| h.value.as_str().to_owned());
    if let Some(ref origin) = origin {
        if origin != "http://localhost:5173" && origin != "http://127.0.0.1:5173" {
            respond(
                req,
                403,
                json!({"code":"FORBIDDEN","error":"Origin tidak diizinkan."}),
            );
            return;
        }
    }
    if req.method() == &Method::Options {
        respond(req, 204, json!(null));
        return;
    }
    let url = req.url().to_owned();
    if req.method() == &Method::Get && url == "/health" {
        respond(
            req,
            200,
            json!({"ok":true,"backend":"sqlite","mode":"termux-dev"}),
        );
        return;
    }
    if req.method() != &Method::Post || !url.starts_with("/api/") {
        respond(
            req,
            404,
            json!({"code":"NOT_FOUND","error":"Rute tidak tersedia."}),
        );
        return;
    }
    if !req.headers().iter().any(|h| {
        h.field.equiv("Content-Type")
            && h.value
                .as_str()
                .to_ascii_lowercase()
                .starts_with("application/json")
    }) {
        respond(
            req,
            415,
            json!({"code":"INVALID_CONTENT_TYPE","error":"Gunakan Content-Type: application/json."}),
        );
        return;
    }
    let mut bytes = Vec::new();
    match req.as_reader().take(MAX_BODY + 1).read_to_end(&mut bytes) {
        Ok(_) if bytes.len() as u64 <= MAX_BODY => (),
        Ok(_) => {
            respond(
                req,
                413,
                json!({"code":"BODY_TOO_LARGE","error":"Body terlalu besar."}),
            );
            return;
        }
        Err(e) => {
            respond(
                req,
                400,
                json!({"code":"INVALID_BODY","error":format!("Gagal membaca body: {e}")}),
            );
            return;
        }
    }
    let args: Value = match serde_json::from_slice(&bytes) {
        Ok(value @ Value::Object(_)) => value,
        _ => {
            respond(
                req,
                400,
                json!({"code":"INVALID_BODY","error":"Body harus objek JSON valid."}),
            );
            return;
        }
    };
    match dispatch(&url[5..], &args, c, path, device) {
        Ok(value) => respond(req, 200, value),
        Err((status, code, error)) => respond(req, status, json!({"code":code,"error":error})),
    }
}
fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let root = env::var_os("ACCUPRO_DEV_DATA_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    let device = license::dev_device_id(&root)?;
    let db_path = root.join("dev_local.db");
    let storage = root.join("dev_custom_storage");
    let mut c = db::open_database(&db_path)?;
    std::fs::create_dir_all(&storage)?;
    let server = Server::http(BIND)?;
    println!(
        "AccuPro HTTP dev {BIND}; SQLite: {}; backup: {}",
        db_path.display(),
        storage.display()
    );
    for req in server.incoming_requests() {
        handle(req, &mut c, &storage, &device)
    }
    Ok(())
}
