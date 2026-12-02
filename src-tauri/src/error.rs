use std::{error::Error, fmt};
#[derive(Debug)]
pub enum AppError {
    Validation(String),
    NotFound(String),
    License(&'static str),
    Database(rusqlite::Error),
    Storage(std::io::Error),
}
impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Validation(_) => "VALIDATION_ERROR",
            Self::NotFound(_) => "NOT_FOUND",
            Self::License(code) => code,
            Self::Database(_) => "DATABASE_ERROR",
            Self::Storage(_) => "STORAGE_ERROR",
        }
    }
}
impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Validation(s) | Self::NotFound(s) => f.write_str(s),
            Self::License(code) => write!(
                f,
                "{code}: {}",
                match *code {
                    "DEVICE_MISMATCH" => "Token bukan untuk perangkat ini.",
                    "TOKEN_ALREADY_USED" =>
                        "Token sudah digunakan atau lebih lama dari lisensi saat ini.",
                    "TOKEN_EXPIRED" => "Token sudah kedaluwarsa.",
                    "CLOCK_TAMPERED" => "Jam perangkat mundur; atur waktu yang benar.",
                    "PUBLIC_KEY_UNCONFIGURED" => "Kunci publik lisensi belum dipasang saat build.",
                    "LICENSE_REQUIRED" =>
                        "Langganan tidak aktif. Aktifkan lisensi untuk membuka data.",
                    "APP_LOCKED" => "Aplikasi terkunci. Masukkan PIN atau gunakan biometrik.",
                    "INVALID_PIN" => "PIN salah.",
                    "PIN_RATE_LIMITED" =>
                        "Terlalu banyak percobaan PIN. Tunggu sebelum mencoba lagi.",
                    "INVALID_RECOVERY" => "Kode pemulihan tidak valid.",
                    "PIN_NOT_SET" => "Buat PIN terlebih dahulu.",
                    "PIN_ALREADY_SET" => "PIN sudah diatur.",
                    "BIOMETRIC_DISABLED" => "Biometrik belum diaktifkan atau tidak tersedia.",
                    "BIOMETRIC_BUSY" => "Verifikasi biometrik masih berlangsung.",
                    "SECURITY_ERROR" => "Verifikasi keamanan gagal.",
                    _ => "Token lisensi tidak valid.",
                }
            ),
            Self::Database(e) => write!(f, "Kesalahan database: {e}"),
            Self::Storage(e) => write!(f, "Kesalahan penyimpanan: {e}"),
        }
    }
}
impl Error for AppError {}
impl From<rusqlite::Error> for AppError {
    fn from(e: rusqlite::Error) -> Self {
        Self::Database(e)
    }
}
impl From<std::io::Error> for AppError {
    fn from(e: std::io::Error) -> Self {
        Self::Storage(e)
    }
}
