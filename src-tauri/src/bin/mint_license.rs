use accupro_lib::{
    models::LicensePayload,
    services::license_service::{sign, valid_device_id},
};
use chrono::{FixedOffset, TimeZone, Utc};
use ed25519_dalek::SigningKey;
use std::{
    env,
    fs::{self, OpenOptions},
    io::Write,
};
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut device = None;
    let mut days = 30_i64;
    let mut extend = None;
    let mut iter = args.iter();
    while let Some(arg) = iter.next() {
        let value = iter.next().ok_or("Opsi harus memiliki nilai")?;
        match arg.as_str() {
            "--device" => device = Some(value.to_owned()),
            "--days" => days = value.parse()?,
            "--extend-from" => extend = Some(value.parse::<i64>()?),
            _ => return Err(format!("Opsi tidak dikenali: {arg}").into()),
        }
    }
    let device =
        device.ok_or("Gunakan --device AP-XXXXXXXX [--days 30] [--extend-from UNIX_TS]")?;
    if !valid_device_id(&device) || !(1..=366).contains(&days) {
        return Err("Device ID atau jumlah hari tidak valid.".into());
    }
    let raw = fs::read_to_string(".license_private.key")?;
    let seed: [u8; 32] = hex::decode(raw.trim())?
        .try_into()
        .map_err(|_| "Seed wajib 64 hex")?;
    let key = SigningKey::from_bytes(&seed);
    let csv = fs::read_to_string("issued_licenses.csv").unwrap_or_default();
    let mut last_exp = 0_i64;
    let mut last_issued = 0_i64;
    for line in csv.lines().skip(1) {
        let fields: Vec<_> = line.split(',').collect();
        if fields.len() != 5 {
            return Err("CSV lisensi rusak; tidak aman untuk mint.".into());
        }
        if fields[1] == device {
            last_issued = last_issued.max(fields[2].parse()?);
            last_exp = last_exp.max(fields[3].parse()?);
        }
    }
    let now = Utc::now().timestamp();
    let issued = now.max(last_issued.saturating_add(1));
    if issued > now + 300 {
        return Err("Terlalu banyak lisensi dicetak dalam 5 menit.".into());
    }
    let start = now.max(last_exp).max(extend.unwrap_or(0));
    let expires = start
        .checked_add(days.checked_mul(86400).ok_or("Hari tidak valid")?)
        .ok_or("Timestamp melewati batas")?;
    let p = LicensePayload {
        license_id: uuid::Uuid::new_v4().to_string(),
        device_id: device,
        plan: "MONTHLY".into(),
        issued_at: issued,
        expires_at: expires,
    };
    let token = sign(&p, &key)?;
    let utc = Utc
        .timestamp_opt(expires, 0)
        .single()
        .ok_or("Timestamp tidak valid")?;
    let wib = utc.with_timezone(&FixedOffset::east_opt(7 * 3600).unwrap());
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open("issued_licenses.csv")?;
    if csv.is_empty() {
        writeln!(file, "license_id,device_id,issued_at,expires_at,plan")?;
    }
    writeln!(
        file,
        "{},{},{},{},{}",
        p.license_id, p.device_id, p.issued_at, p.expires_at, p.plan
    )?;
    file.sync_all()?;
    println!(
        "Token: {token}\nKedaluwarsa UTC: {}\nKedaluwarsa WIB: {}",
        utc.to_rfc3339(),
        wib.to_rfc3339()
    );
    Ok(())
}
fn main() {
    if let Err(e) = run() {
        eprintln!("Gagal mint lisensi: {e}");
        std::process::exit(1);
    }
}
