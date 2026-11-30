package id.makassar.monsalapor.firebase

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.Companion.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
import com.google.firebase.Firebase
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import id.makassar.monsalapor.BuildConfig
import id.makassar.monsalapor.R
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

private const val AUTH_TAG = "Auth"
private const val AUTO_SIGN_IN_TIMEOUT_MS = 2_500L

internal tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

internal fun FirebaseAuth.authStateFlow(): Flow<FirebaseUser?> = callbackFlow {
    val listener = FirebaseAuth.AuthStateListener { auth ->
        trySend(auth.currentUser)
    }
    addAuthStateListener(listener)
    awaitClose { removeAuthStateListener(listener) }
}

fun attemptAutoSignIn(
    context: Context,
    credentialManager: CredentialManager,
    onAuthSuccess: () -> Unit,
    onUnauthenticated: () -> Unit,
    scope: CoroutineScope,
) {
    val currentUser = runCatching { Firebase.auth.currentUser }.getOrNull()
    if (currentUser != null) {
        onAuthSuccess()
        return
    }
    val activity = context.findActivity()
    if (activity == null) {
        onUnauthenticated()
        return
    }
    val clientId = try {
        context.getString(R.string.default_web_client_id)
    } catch (_: Exception) {
        onUnauthenticated()
        return
    }
    val googleIdOption = GetGoogleIdOption.Builder()
        .setFilterByAuthorizedAccounts(true)
        .setServerClientId(clientId)
        .setAutoSelectEnabled(true)
        .build()
    val request = GetCredentialRequest.Builder()
        .addCredentialOption(googleIdOption)
        .build()
    scope.launch {
        try {
            val cred = withTimeout(AUTO_SIGN_IN_TIMEOUT_MS) {
                credentialManager.getCredential(activity, request).credential
            }
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                Firebase.auth.signInWithCredential(
                    GoogleAuthProvider.getCredential(token, null),
                ).await()
                onAuthSuccess()
            } else {
                onUnauthenticated()
            }
        } catch (e: NoCredentialException) {
            Log.d(AUTH_TAG, "No cached Google credential available for auto sign-in: ${e.message}")
            onUnauthenticated()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Throwable) {
            onUnauthenticated()
        }
    }
}

fun onGoogleSignInClicked(
    context: Context,
    credentialManager: CredentialManager,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit,
    scope: CoroutineScope,
    onAuthCancelled: () -> Unit = {},
    preferAuthorizedAccounts: Boolean = false,
    expectedEmail: String? = null,
) {
    val clientId = try {
        context.getString(R.string.default_web_client_id)
    } catch (_: Exception) {
        onAuthError("Konfigurasi Google Sign-In tidak ditemukan (default_web_client_id).")
        return
    }
    val activity = context.findActivity()
    if (activity == null) {
        onAuthError("Konteks Activity tidak tersedia untuk Google Sign-In.")
        return
    }
    val normalizedExpectedEmail = expectedEmail?.trim()?.lowercase(java.util.Locale.US)
        ?.takeIf { it.isNotBlank() }

    suspend fun fetchGoogleCredential(): androidx.credentials.Credential {
        if (preferAuthorizedAccounts) {
            val authorizedRequest = GetCredentialRequest.Builder()
                .addCredentialOption(
                    GetGoogleIdOption.Builder()
                        .setFilterByAuthorizedAccounts(true)
                        .setServerClientId(clientId)
                        .setAutoSelectEnabled(false)
                        .build(),
                )
                .build()
            try {
                return credentialManager.getCredential(activity, authorizedRequest).credential
            } catch (_: NoCredentialException) {
                // No previously authorized Google account cached on device; fall back to full Google account picker
            }
        }
        val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()
        return credentialManager.getCredential(activity, request).credential
    }

    scope.launch {
        try {
            val cred = fetchGoogleCredential()
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val googleCredential = GoogleIdTokenCredential.createFrom(cred.data)
                val chosenEmail = googleCredential.id.trim().lowercase(java.util.Locale.US)
                if (normalizedExpectedEmail != null && chosenEmail.isNotBlank() && chosenEmail != normalizedExpectedEmail) {
                    onAuthError(
                        "Akun Google yang dipilih ($chosenEmail) berbeda dengan email terdaftar ($normalizedExpectedEmail). Silakan pilih akun $normalizedExpectedEmail atau kosongkan kolom email.",
                    )
                    return@launch
                }
                Firebase.auth.signInWithCredential(
                    GoogleAuthProvider.getCredential(googleCredential.idToken, null),
                ).await()
                onAuthSuccess()
            } else {
                onAuthError("Jenis kredensial tidak dikenali.")
            }
        } catch (e: GetCredentialCancellationException) {
            Log.w(AUTH_TAG, "Google Sign-In flow cancelled or dismissed: ${e.message}", e)
            onAuthCancelled()
        } catch (e: NoCredentialException) {
            Log.w(AUTH_TAG, "No Google account available on device: ${e.message}", e)
            onAuthError("Belum ada akun Google yang tersedia di perangkat ini. Silakan tambahkan akun Google di Pengaturan perangkat.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(AUTH_TAG, "Google Sign-In failed", e)
            onAuthError(e.localizedMessage ?: "Gagal masuk dengan Google.")
        }
    }
}

fun signOutWithCleanup(
    credentialManager: CredentialManager,
    scope: CoroutineScope,
    onSignOutComplete: () -> Unit = {},
) {
    scope.launch {
        withContext(NonCancellable) {
            try {
                credentialManager.clearCredentialState(ClearCredentialStateRequest())
            } catch (e: Exception) {
                Log.w(AUTH_TAG, "Failed to clear credential state: ${e.message}")
            } finally {
                Firebase.auth.signOut()
                onSignOutComplete()
            }
        }
    }
}

sealed interface PasswordResetResult {
    data class Sent(val message: String) : PasswordResetResult
    data class Error(val message: String) : PasswordResetResult
}

internal val RECOVERY_EMAIL_REGEX = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

internal const val GENERIC_PASSWORD_RESET_SENT_MESSAGE =
    "Jika email tersebut terdaftar di Firebase Auth, tautan pemulihan kata sandi yang aman telah dikirim. Periksa kotak masuk atau folder spam Anda."

internal fun normalizeRecoveryEmail(rawEmail: String): String? {
    val normalized = rawEmail.trim().lowercase(java.util.Locale.US)
    if (normalized.length !in 5..150) return null
    return normalized.takeIf { RECOVERY_EMAIL_REGEX.matches(it) }
}

/**
 * Sends a Firebase Auth password recovery email with strict validation and
 * anti-enumeration responses (never discloses whether an email exists).
 */
suspend fun sendSecurePasswordResetEmail(
    rawEmail: String,
    firebaseAuth: FirebaseAuth? = null,
): PasswordResetResult {
    val validEmail = normalizeRecoveryEmail(rawEmail)
        ?: return PasswordResetResult.Error(
            "Masukkan alamat email terdaftar yang valid (contoh: nama@belajar.id atau nama@gmail.com).",
        )

    return try {
        val auth = firebaseAuth ?: Firebase.auth
        auth.useAppLanguage()
        auth.sendPasswordResetEmail(validEmail).await()
        PasswordResetResult.Sent(GENERIC_PASSWORD_RESET_SENT_MESSAGE)
    } catch (e: CancellationException) {
        throw e
    } catch (_: FirebaseAuthInvalidUserException) {
        // Anti-enumeration: respond identically when email is not registered
        PasswordResetResult.Sent(GENERIC_PASSWORD_RESET_SENT_MESSAGE)
    } catch (_: FirebaseAuthInvalidCredentialsException) {
        PasswordResetResult.Error(
            "Format alamat email tidak valid. Periksa kembali penulisan email Anda.",
        )
    } catch (_: FirebaseTooManyRequestsException) {
        PasswordResetResult.Error(
            "Terlalu banyak permintaan pemulihan kata sandi. Tunggu beberapa menit lalu coba lagi.",
        )
    } catch (_: FirebaseNetworkException) {
        PasswordResetResult.Error(
            "Koneksi internet tidak tersedia. Periksa jaringan Anda lalu coba lagi.",
        )
    } catch (e: Exception) {
        if (BuildConfig.DEBUG) {
            Log.e(AUTH_TAG, "Password reset request failed: ${e.javaClass.simpleName}", e)
        }
        PasswordResetResult.Error(
            "Tidak dapat mengirim email pemulihan saat ini. Pastikan koneksi aktif atau gunakan Google Sign-In.",
        )
    }
}
