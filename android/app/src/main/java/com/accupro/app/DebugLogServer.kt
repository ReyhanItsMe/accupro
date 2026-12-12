package com.accupro.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.ArrayDeque
import java.util.Date
import java.util.Locale
import kotlin.concurrent.thread

/**
 * Log debug untuk Termux. Hanya berjalan di build yang debuggable (varian debugLog).
 *
 * - Hanya di loopback (127.0.0.1). Build release tidak membuka port.
 * - Aplikasi lain di HP yang sama bisa menghubungi loopback, jadi setiap sesi memakai kode acak.
 *   Kode itu tampil di notifikasi AccuPro dan hanya diketahui pemilik HP.
 * - Kode berubah setiap aplikasi dibuka.
 *
 * Sambung dari Termux: nc 127.0.0.1 8765, lalu ketik kode dari notifikasi.
 */
object DebugLogServer {
    const val PORT = 8765
    private const val RECENT_LINES = 300
    private const val MAX_LINE = 2000
    private const val AUTH_TIMEOUT_MS = 15_000
    private const val CODE_LENGTH = 12
    private const val CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
    private const val CHANNEL_ID = "accupro_debug"
    private const val NOTIFICATION_ID = 8765
    private val lock = Any()
    private val clients = ArrayList<BufferedWriter>()
    private val recent = ArrayDeque<String>()
    private val stamp = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
    private val random = SecureRandom()
    private var code = ""

    @Volatile
    var running = false
        private set

    private val secretPatterns = listOf(
        Regex("""Bearer\s+[A-Za-z0-9._\-]+""") to "Bearer ***",
        Regex("""(?i)("?(?:access_?token|id_?token|refresh_?token|password|pin|recovery_?code|kode_?pemulihan)"?\s*[:=]\s*)"?[^"\s,}&]+""") to "$1***",
    )

    /** Menghapus token dan PIN sebelum baris dikirim. */
    fun redact(text: String): String {
        var out = text
        for ((pattern, replacement) in secretPatterns) out = pattern.replace(out, replacement)
        return if (out.length > MAX_LINE) out.substring(0, MAX_LINE) + "…" else out
    }

    fun start(context: Context, debuggable: Boolean) {
        if (!debuggable || running) return
        val server = try {
            ServerSocket(PORT, 4, InetAddress.getLoopbackAddress())
        } catch (e: Exception) {
            Log.w("AccuPro", "Debug log tidak bisa membuka 127.0.0.1:$PORT", e)
            return
        }
        code = newCode()
        running = true
        thread(name = "accupro-debug-accept", isDaemon = true) {
            while (!server.isClosed) {
                try {
                    val client = server.accept()
                    thread(name = "accupro-debug-client", isDaemon = true) { attach(client) }
                } catch (e: Exception) {
                    if (server.isClosed) break
                }
            }
        }
        announce(context)
        log("INFO", "debug log aktif di 127.0.0.1:$PORT")
    }

    private fun newCode(): String = buildString {
        repeat(CODE_LENGTH) { append(CODE_ALPHABET[random.nextInt(CODE_ALPHABET.length)]) }
    }

    private fun announce(context: Context) {
        Log.i("AccuPro", "Kode log debug: $code")
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                manager.createNotificationChannel(
                    NotificationChannel(CHANNEL_ID, "Log debug", NotificationManager.IMPORTANCE_LOW)
                )
            }
            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_warning)
                .setContentTitle("AccuPro log debug aktif")
                .setContentText("Kode: $code")
                .setStyle(NotificationCompat.BigTextStyle().bigText(
                    "Kode: $code\nDi Termux: nc 127.0.0.1 $PORT, lalu ketik kode ini."
                ))
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .build()
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
        } catch (e: Exception) {
            // Tanpa izin notifikasi, kode hanya ada di logcat (adb logcat -s AccuPro).
            Log.w("AccuPro", "Notifikasi kode log debug tidak tampil", e)
        }
    }

    private fun attach(client: Socket) {
        var registered: BufferedWriter? = null
        try {
            client.soTimeout = AUTH_TIMEOUT_MS
            val reader = BufferedReader(InputStreamReader(client.getInputStream(), Charsets.UTF_8))
            val writer = BufferedWriter(OutputStreamWriter(client.getOutputStream(), Charsets.UTF_8))
            writer.write("Kode dari notifikasi AccuPro: ")
            writer.flush()
            val given = reader.readLine()?.trim() ?: return
            val matches = MessageDigest.isEqual(given.toByteArray(Charsets.UTF_8), code.toByteArray(Charsets.UTF_8))
            if (!matches) {
                writer.write("\nKode salah.\n")
                writer.flush()
                return
            }
            client.soTimeout = 0
            synchronized(lock) {
                writer.write("\nTerhubung.\n")
                for (line in recent) {
                    writer.write(line)
                    writer.write("\n")
                }
                writer.flush()
                clients.add(writer)
            }
            registered = writer
            // Baca sampai klien menutup koneksi.
            while (reader.read() != -1) { /* klien tidak mengirim apa pun setelah terhubung */ }
        } catch (e: Exception) {
            // Koneksi putus atau tidak menjawab. Dibersihkan di bawah.
        } finally {
            registered?.let { w -> synchronized(lock) { clients.remove(w) } }
            try { client.close() } catch (e: Exception) { /* sudah tertutup */ }
        }
    }

    fun log(level: String, message: String) {
        val text = redact(message)
        synchronized(lock) {
            val line = "${stamp.format(Date())} [$level] $text"
            recent.addLast(line)
            while (recent.size > RECENT_LINES) recent.removeFirst()
            val dead = ArrayList<BufferedWriter>()
            for (writer in clients) {
                try {
                    writer.write(line)
                    writer.write("\n")
                    writer.flush()
                } catch (e: Exception) {
                    dead.add(writer)
                }
            }
            clients.removeAll(dead.toSet())
        }
        Log.d("AccuPro-Debug", "[$level] $text")
    }
}
