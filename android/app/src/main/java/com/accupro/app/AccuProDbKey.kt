package com.accupro.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Device-bound random Go encrypted-database key. The wrapping key stays in AndroidKeyStore.
 * The wrapped 256-bit data key is stored in private SharedPreferences only.
 * Existing ciphertext with a missing/invalid key must fail closed; never reset the DB.
 * Shared with the v0.20 helper, but the Go SQLite image is NOT SQLCipher-compatible.
 */
object AccuProDbKey {
    private const val ALIAS = "accupro-v20-database-wrap"
    private const val PREFS = "accupro_key_v20"
    private const val FIELD = "wrapped_database_key"

    @JvmStatic fun getOrCreate(context: Context): String {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val existing = preferences.getString(FIELD, null)
        // Do not replace a lost Keystore key if its ciphertext still exists.
        if (existing != null && !store.containsAlias(ALIAS)) error("Kunci Android Keystore hilang; pulihkan dari backup portabel.")
        val wrappingKey = if (store.containsAlias(ALIAS)) {
            store.getKey(ALIAS, null) as SecretKey
        } else {
            KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
                init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setRandomizedEncryptionRequired(true)
                    .build())
            }.generateKey()
        }
        val key = if (existing != null) {
            val bytes = Base64.decode(existing, Base64.NO_WRAP)
            require(bytes.size >= 12 + 16) { "Kunci database rusak" }
            Cipher.getInstance("AES/GCM/NoPadding").run {
                init(Cipher.DECRYPT_MODE, wrappingKey, GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
                doFinal(bytes.copyOfRange(12, bytes.size))
            }
        } else {
            val random = ByteArray(32).also(SecureRandom()::nextBytes)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, wrappingKey) }
            val wrapped = cipher.iv + cipher.doFinal(random)
            check(preferences.edit().putString(FIELD, Base64.encodeToString(wrapped, Base64.NO_WRAP)).commit()) {
                "Tidak dapat menyimpan kunci database"
            }
            random
        }
        require(key.size == 32) { "Ukuran kunci database tidak benar" }
        return key.joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }
}
