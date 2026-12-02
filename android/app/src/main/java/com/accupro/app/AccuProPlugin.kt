package com.accupro.app

import android.app.Activity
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
        try {
            val key = AccuProDbKey.getOrCreate(context)
            val rawId = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
                ?: error("ANDROID_ID unavailable")
            val digest = MessageDigest.getInstance("SHA-256").digest("accupro-v1$rawId".toByteArray(Charsets.UTF_8))
            val deviceId = "AP-" + digest.take(4).joinToString("") { "%02X".format(it.toInt() and 0xff) }
            val publicKey = context.assets.open("accu_public_key.hex").bufferedReader().use { it.readText().trim() }
            require(publicKey.matches(Regex("[0-9a-fA-F]{64}"))) { "License public key not configured" }
            Mobile.init(context.applicationInfo.dataDir, deviceId, key, publicKey)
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
        val allowed = BiometricManager.from(context).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        if (allowed != BiometricManager.BIOMETRIC_SUCCESS) { call.reject("Biometrik kuat tidak tersedia; gunakan PIN"); return }
        val cipher = try {
            AccuProBiometricKey.cipherForPrompt(allowCreateOrRotate = enable)
        } catch (e: Exception) {
            call.reject(e.message ?: "Kunci biometrik tidak tersedia; masuk dengan PIN.")
            return
        }
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(if(enable) "Aktifkan biometrik AccuPro" else "Buka AccuPro")
            .setSubtitle("Verifikasi biometrik kuat pada perangkat")
            .setNegativeButtonText(if(enable) "Batal" else "Gunakan PIN")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .build()
        val prompt = BiometricPrompt(activity as androidx.fragment.app.FragmentActivity,
            ContextCompat.getMainExecutor(context), object: BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    try {
                        val proof = result.cryptoObject?.cipher?.doFinal("AccuPro biometric gate v1".toByteArray(Charsets.UTF_8))
                        check(proof != null && proof.isNotEmpty()) { "Verifikasi kriptografis biometrik gagal" }
                        val response = if (enable) Mobile.biometricSet(pin, true) else Mobile.biometricUnlock()
                        ok(call, response)
                    } catch (e: Exception) { call.reject(e.message ?: "Biometrik ditolak oleh backend") }
                }
                override fun onAuthenticationError(code:Int, message:CharSequence) { call.reject("Biometrik dibatalkan/gagal: $message") }
            })
        prompt.authenticate(info, BiometricPrompt.CryptoObject(cipher))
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
