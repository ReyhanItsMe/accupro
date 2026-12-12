package com.accupro.app

import android.app.Activity
import android.content.pm.ApplicationInfo
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.util.Base64
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.accupro.gobackend.mobile.Mobile
import java.security.MessageDigest
import java.io.ByteArrayOutputStream

@CapacitorPlugin(name = "AccuProNative")
class AccuProPlugin: Plugin() {
    private var initError: String? = null
    override fun load() {
        super.load()
        // Hanya APK debug yang membuka log di 127.0.0.1. Release tidak pernah membuka port.
        DebugLogServer.start(context, (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0)
        try {
            val key = AccuProDbKey.getOrCreate(context)
            val rawId = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
                ?: error("ANDROID_ID unavailable")
            val digest = MessageDigest.getInstance("SHA-256").digest("accupro-v1$rawId".toByteArray(Charsets.UTF_8))
            val deviceId = "AP-" + digest.take(4).joinToString("") { "%02X".format(it.toInt() and 0xff) }
            // Keep the fourth ABI argument for compatibility; the release AAR embeds the key.
            Mobile.init(context.applicationInfo.dataDir, deviceId, key, "")
        } catch (e: Exception) { initError = e.message ?: "Native backend initialization failed" }
    }
    private fun ready(call: PluginCall): Boolean {
        initError?.let { call.reject(it); return false }
        return true
    }
    private fun ok(call: PluginCall, value: Any?) {
        val result = JSObject(); result.put("result", value); call.resolve(result)
    }
    // The Go biometric flag is authoritative. After disabling it, a leftover alias cannot unlock the app.
    // Keep cleanup best-effort so a committed PIN reset is not reported as a failed operation.
    private fun deleteBiometricKeyBestEffort() {
        try { AccuProBiometricKey.delete() }
        catch (e: Exception) { Log.w("AccuPro", "Biometric Keystore cleanup failed; backend flag is authoritative", e) }
    }
    // Screenshot policy (FLAG_SECURE). Default blocked; the user may turn it off for reports.
    @PluginMethod fun getScreenshotBlocked(call: PluginCall) {
        val result = JSObject(); result.put("blocked", ScreenshotPolicy.isBlocked(context)); call.resolve(result)
    }
    @PluginMethod fun setScreenshotBlocked(call: PluginCall) {
        val blocked = call.getBoolean("blocked") ?: return call.reject("blocked missing")
        val host = activity ?: return call.reject("AccuPro belum siap. Coba lagi.")
        ScreenshotPolicy.setBlocked(context, blocked)
        host.runOnUiThread { ScreenshotPolicy.apply(host, blocked) }
        val result = JSObject(); result.put("blocked", blocked); call.resolve(result)
    }
    // Debug log untuk Termux. Di build release, status tidak aktif dan log diabaikan.
    @PluginMethod fun debugStatus(call: PluginCall) {
        val result = JSObject(); result.put("enabled", DebugLogServer.running); result.put("port", DebugLogServer.PORT); call.resolve(result)
    }
    @PluginMethod fun debugLog(call: PluginCall) {
        if (DebugLogServer.running) DebugLogServer.log(call.getString("level") ?: "LOG", call.getString("message") ?: "")
        call.resolve()
    }
    @PluginMethod fun invoke(call: PluginCall) {
        if (!ready(call)) return
        val cmd = call.getString("cmd") ?: return call.reject("cmd missing")
        val args = call.getString("args") ?: "{}"
        if (cmd == "set_biometric_enabled") {
            val body = try { org.json.JSONObject(args).let { it.optJSONObject("payload") ?: it } }
                       catch (e: Exception) { call.reject("Invalid biometric request"); return }
            val pin = body.optString("pin")
            if (body.optBoolean("enabled")) { prompt(call, true, pin); return }
            try {
                val response = Mobile.biometricSet(pin, false)
                deleteBiometricKeyBestEffort()
                ok(call, response)
            } catch (e: Exception) { call.reject(e.message ?: "PIN invalid") }
            return
        }
        if (cmd == "unlock_biometric") { prompt(call, false, ""); return }
        if (cmd == "reset_pin" || cmd == "disable_pin") {
            try {
                val response = Mobile.invoke(cmd, args)
                deleteBiometricKeyBestEffort()
                ok(call, response)
            } catch (e: Exception) { call.reject(e.message ?: "Backend error") }
            return
        }
        try { ok(call, Mobile.invoke(cmd,args)) } catch(e:Exception){ call.reject(e.message ?: "Backend error") }
    }
    private fun prompt(call: PluginCall, enable: Boolean, pin: String) {
        if (!ready(call)) return
        val host = activity as? androidx.fragment.app.FragmentActivity
        if (host == null) {
            call.reject("AccuPro belum siap menampilkan verifikasi. Buka kembali aplikasi atau gunakan PIN.")
            return
        }
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG
        val allowed = try {
            BiometricManager.from(host).canAuthenticate(authenticators)
        } catch (e: Exception) {
            Log.w("AccuPro", "Could not check biometric availability", e)
            call.reject("Biometrik sedang tidak tersedia. Kamu tetap bisa masuk dengan PIN.")
            return
        }
        if (allowed != BiometricManager.BIOMETRIC_SUCCESS) {
            val message = when (allowed) {
                BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> "HP ini belum mendukung biometrik untuk AccuPro. Gunakan PIN."
                BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> "Tambahkan sidik jari atau wajah di Setelan HP, lalu coba lagi. PIN tetap bisa digunakan."
                else -> "Biometrik sedang tidak siap. Coba lagi nanti atau gunakan PIN."
            }
            call.reject(message)
            return
        }
        val cipher = try {
            AccuProBiometricKey.cipherForPrompt(allowCreateOrRotate = enable)
        } catch (e: Exception) {
            Log.w("AccuPro", "Could not prepare biometric verification", e)
            call.reject("Biometrik belum bisa disiapkan. Coba lagi atau gunakan PIN.")
            return
        }
        val info = try {
            BiometricPrompt.PromptInfo.Builder()
                .setTitle(if (enable) "Aktifkan sidik jari atau wajah" else "Buka AccuPro")
                .setSubtitle("Ikuti petunjuk di layar HP")
                .setNegativeButtonText(if (enable) "Batal" else "Gunakan PIN")
                .setAllowedAuthenticators(authenticators)
                .build()
        } catch (e: Exception) {
            Log.w("AccuPro", "Could not prepare biometric screen", e)
            call.reject("Layar biometrik belum bisa dibuka. Coba lagi atau gunakan PIN.")
            return
        }
        host.runOnUiThread {
            if (host.isFinishing || host.isDestroyed) {
                call.reject("Layar AccuPro sedang ditutup. Buka kembali aplikasi, lalu coba lagi.")
                return@runOnUiThread
            }
            try {
                val prompt = BiometricPrompt(host, ContextCompat.getMainExecutor(host), object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        try {
                            val authenticatedCipher = result.cryptoObject?.cipher
                                ?: error("Verifikasi belum selesai")
                            val proof = authenticatedCipher.doFinal("AccuPro biometric gate v1".toByteArray(Charsets.UTF_8))
                            check(proof.isNotEmpty()) { "Verifikasi belum selesai" }
                            val response = if (enable) Mobile.biometricSet(pin, true) else Mobile.biometricUnlock()
                            ok(call, response)
                        } catch (e: Exception) {
                            Log.w("AccuPro", "Biometric verification did not complete", e)
                            val detail = e.message?.uppercase().orEmpty()
                            val message = when {
                                detail.contains("RATE_LIMITED") -> "Terlalu banyak percobaan PIN. Tunggu sebentar, lalu coba lagi."
                                detail.contains("INVALID_PIN") || detail.contains("PIN INVALID") -> "PIN salah. Periksa kembali dan coba lagi."
                                enable -> "Biometrik belum berhasil diaktifkan. Periksa PIN lalu coba lagi."
                                else -> "Tidak berhasil membuka dengan biometrik. Silakan gunakan PIN."
                            }
                            call.reject(message)
                        }
                    }

                    override fun onAuthenticationError(code: Int, message: CharSequence) {
                        if (!enable && code == BiometricPrompt.ERROR_NEGATIVE_BUTTON) {
                            call.reject("Pengguna memilih PIN untuk membuka AccuPro.", "PIN_FALLBACK_SELECTED")
                            return
                        }
                        call.reject("Proses biometrik tidak selesai. Kamu tetap bisa masuk dengan PIN atau coba lagi.")
                    }
                })
                prompt.authenticate(info, BiometricPrompt.CryptoObject(cipher))
            } catch (e: Exception) {
                Log.e("AccuPro", "Could not show biometric screen", e)
                call.reject("Biometrik tidak bisa dibuka saat ini. Coba lagi atau gunakan PIN.")
            }
        }
    }
    @PluginMethod fun pickSave(call: PluginCall) {
        val file = call.getString("defaultFileName") ?: "backup.apbak"
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(call.getString("mimeType") ?: "application/octet-stream")
            .putExtra(Intent.EXTRA_TITLE,file)
        startActivityForResult(call,intent,"pickedSave")
    }
    @ActivityCallback private fun pickedSave(call: PluginCall, result: ActivityResult) {
        ok(call,if(result.resultCode == Activity.RESULT_OK) result.data?.data?.toString() else null)
    }
    @PluginMethod fun pickOpen(call:PluginCall) {
        val intent=Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
        startActivityForResult(call,intent,"pickedOpen")
    }
    @ActivityCallback private fun pickedOpen(call:PluginCall,result:ActivityResult) {
        val list=org.json.JSONArray();if(result.resultCode==Activity.RESULT_OK) result.data?.data?.let { list.put(it.toString()) }
        ok(call,list)
    }
    private fun uri(call:PluginCall):Uri {
        val text=call.getString("uri") ?: error("URI missing")
        val parsed=Uri.parse(text)
        require(parsed.scheme=="content") { "Only SAF document URIs are allowed" }
        return parsed
    }
    @PluginMethod fun writeUri(call:PluginCall) {
        try {
            val data=Base64.decode(call.getString("data") ?: "",Base64.DEFAULT)
            require(data.size<=22_000_000){"File exceeds size limit"}
            context.contentResolver.openOutputStream(uri(call),"wt")?.use { it.write(data);it.flush() } ?: error("Cannot write document")
            ok(call,null)
        }catch(e:Exception){call.reject(e.message ?: "Write failed")}
    }
    @PluginMethod fun readUri(call:PluginCall) {
        try {
            val data=context.contentResolver.openInputStream(uri(call))?.use { stream ->
                val out=ByteArrayOutputStream();val buf=ByteArray(8192)
                while (true) { val n=stream.read(buf);if(n<0) break;require(out.size()+n<=22_000_000){"File exceeds size limit"};out.write(buf,0,n) }
                out.toByteArray()
            } ?: error("Cannot open document")
            require(data.size<=22_000_000){"File exceeds size limit"}
            ok(call,Base64.encodeToString(data,Base64.NO_WRAP))
        }catch(e:Exception){call.reject(e.message ?: "Read failed")}
    }
    @PluginMethod fun getFileByteLength(call:PluginCall) {
        try { context.contentResolver.openAssetFileDescriptor(uri(call),"r")?.use { ok(call,it.length) } ?: error("Cannot stat file") }
        catch(e:Exception){call.reject(e.message ?: "Stat failed")}
    }
}
