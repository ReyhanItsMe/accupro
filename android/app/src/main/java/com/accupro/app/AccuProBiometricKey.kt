package com.accupro.app

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/**
 * Per-use Android Keystore key for biometric authentication.
 * This key is an authentication proof only; it is NOT the SQLite encryption key.
 */
object AccuProBiometricKey {
    private const val ALIAS = "accupro-biometric-gate-v1"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"

    fun cipherForPrompt(allowCreateOrRotate: Boolean): Cipher {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        var key = if (store.containsAlias(ALIAS)) {
            store.getKey(ALIAS, null) as SecretKey
        } else {
            if (!allowCreateOrRotate) error("Kunci biometrik tidak ditemukan. Masuk dengan PIN, lalu aktifkan ulang biometrik.")
            generateKey()
        }
        val cipher = Cipher.getInstance(TRANSFORMATION)
        try {
            cipher.init(Cipher.ENCRYPT_MODE, key)
        } catch (invalidated: KeyPermanentlyInvalidatedException) {
            if (!allowCreateOrRotate) {
                throw IllegalStateException("Biometrik berubah atau kuncinya dicabut. Masuk dengan PIN, lalu aktifkan ulang biometrik.", invalidated)
            }
            store.deleteEntry(ALIAS)
            key = generateKey()
            cipher.init(Cipher.ENCRYPT_MODE, key)
        }
        return cipher
    }

    fun delete() {
        KeyStore.getInstance("AndroidKeyStore").apply {
            load(null)
            if (containsAlias(ALIAS)) deleteEntry(ALIAS)
        }
    }

    private fun generateKey(): SecretKey {
        val builder = KeyGenParameterSpec.Builder(
            ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .setUserAuthenticationRequired(true)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
        } else {
            @Suppress("DEPRECATION")
            builder.setUserAuthenticationValidityDurationSeconds(-1)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder.setInvalidatedByBiometricEnrollment(true)
        }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(builder.build())
        return generator.generateKey()
    }
}
