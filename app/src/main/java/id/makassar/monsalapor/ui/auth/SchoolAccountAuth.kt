package id.makassar.monsalapor.ui.auth

import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import id.makassar.monsalapor.config.MonsaEnvironment
import id.makassar.monsalapor.data.SchoolRole
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

/**
 * Represents a direct school-account login session (e.g., default Admin "admin"
 * or a school backend account authenticated via `/api/auth/login`).
 *
 * Cloud Firestore features remain strictly gated behind Google Sign-In via
 * Jetpack Credential Manager.
 */
data class SchoolAccountSession(
    val uid: String,
    val username: String,
    val displayName: String,
    val role: SchoolRole,
    val authToken: String = "",
    val source: String = SOURCE_LOCAL,
) {
    companion object {
        const val SOURCE_API = "school_api"
        const val SOURCE_LOCAL = "school_local"

        val Saver: Saver<SchoolAccountSession?, Any> = listSaver(
            save = { session ->
                if (session == null) {
                    emptyList()
                } else {
                    listOf(
                        session.uid,
                        session.username,
                        session.displayName,
                        session.role.code,
                        session.authToken,
                        session.source,
                    )
                }
            },
            restore = { saved ->
                if (saved.size < 6) {
                    null
                } else {
                    SchoolAccountSession(
                        uid = saved[0],
                        username = saved[1],
                        displayName = saved[2],
                        role = SchoolRole.fromCode(saved[3]),
                        authToken = saved[4],
                        source = saved[5],
                    )
                }
            },
        )
    }
}

private data class LocalDefaultSchoolAccount(
    val uid: String,
    val username: String,
    val legacyAliases: Set<String>,
    val password: String,
    val displayName: String,
    val role: SchoolRole,
    val authToken: String,
)

private val LOCAL_DEFAULT_ACCOUNTS = listOf(
    LocalDefaultSchoolAccount(
        uid = "4",
        username = "admin",
        legacyAliases = setOf("admin@monsa.sch.id"),
        password = "demo123",
        displayName = "Andi Windayani, S.Pd., M.Pd. (Kepsek/Admin)",
        role = SchoolRole.ADMIN_SEKOLAH,
        authToken = "local-4-v1",
    ),
)

/**
 * Pure local authenticator used when the school HTTP API server is not configured
 * or unreachable in preview/offline mode (unless demo mode is explicitly disabled).
 */
internal fun authenticateLocalSchoolAccount(
    rawIdentifier: String,
    password: String,
    demoDisabled: Boolean = MonsaEnvironment.isDemoDisabled,
): Result<SchoolAccountSession> {
    val cleanIdent = rawIdentifier.trim().lowercase()
    if (cleanIdent.isEmpty()) {
        return Result.failure(
            IllegalArgumentException("Masukkan \"admin\" atau alamat email akun terdaftar Anda."),
        )
    }
    if (password.isBlank()) {
        return Result.failure(
            IllegalArgumentException("Masukkan kata sandi akun Anda terlebih dahulu."),
        )
    }
    if (demoDisabled) {
        return Result.failure(
            IllegalStateException(
                "Server akun sekolah tidak terjangkau saat ini. Gunakan tombol \"Masuk dengan Google\" di bawah.",
            ),
        )
    }

    val matched = LOCAL_DEFAULT_ACCOUNTS.firstOrNull { account ->
        account.username == cleanIdent || cleanIdent in account.legacyAliases
    }

    if (matched != null) {
        if (password != matched.password) {
            return Result.failure(
                IllegalArgumentException(
                    "Kata sandi akun Admin salah. Untuk akun Admin bawaan gunakan username \"admin\" dan kata sandi \"demo123\".",
                ),
            )
        }
        return Result.success(
            SchoolAccountSession(
                uid = matched.uid,
                username = matched.username,
                displayName = matched.displayName,
                role = matched.role,
                authToken = matched.authToken,
                source = SchoolAccountSession.SOURCE_LOCAL,
            ),
        )
    }

    return Result.failure(
        IllegalArgumentException(
            "Akun \"$cleanIdent\" belum terhubung ke server sekolah lokal. Gunakan tombol \"Masuk dengan Google\" di bawah untuk masuk dengan email terdaftar, atau gunakan username \"admin\" untuk Dashboard Admin.",
        ),
    )
}

/**
 * Authenticates a school account (`admin` or registered email + password):
 * 1. Attempts the configured school portal API (`POST /api/auth/login`) with a short timeout.
 * 2. If the server explicitly rejects credentials (HTTP 401/403), surfaces the server message.
 * 3. If the server is unreachable (offline/preview without hosted Python API), falls back to
 *    local school credentials (`admin` / `demo123`) so Admin can immediately access Dashboard.
 */
suspend fun authenticateSchoolAccount(
    rawIdentifier: String,
    password: String,
): Result<SchoolAccountSession> = withContext(Dispatchers.IO) {
    val cleanIdent = rawIdentifier.trim().lowercase()
    val apiBase = MonsaEnvironment.apiBaseUrl.trim().trimEnd('/')

    if (apiBase.startsWith("https://") || apiBase.startsWith("http://")) {
        val remoteAttempt = runCatching {
            requestRemoteSchoolLogin(
                apiBaseUrl = apiBase,
                identifier = cleanIdent,
                password = password,
            )
        }.getOrNull()

        if (remoteAttempt != null) {
            return@withContext remoteAttempt
        }
    }

    authenticateLocalSchoolAccount(
        rawIdentifier = cleanIdent,
        password = password,
        demoDisabled = MonsaEnvironment.isDemoDisabled,
    )
}

private fun requestRemoteSchoolLogin(
    apiBaseUrl: String,
    identifier: String,
    password: String,
): Result<SchoolAccountSession>? {
    val endpoint = URL("$apiBaseUrl/api/auth/login")
    val conn = (endpoint.openConnection() as? HttpURLConnection) ?: return null
    return try {
        conn.requestMethod = "POST"
        conn.connectTimeout = 2_500
        conn.readTimeout = 2_500
        conn.doInput = true
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8")
        conn.setRequestProperty("Accept", "application/json")
        conn.setRequestProperty("X-Tenant-Code", "MONSA-01")

        val payload = JSONObject().apply {
            put("phone_or_email", identifier)
            put("password", password)
        }.toString()

        OutputStreamWriter(conn.outputStream, StandardCharsets.UTF_8).use { writer ->
            writer.write(payload)
            writer.flush()
        }

        val status = conn.responseCode
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val bodyText = stream?.let { input ->
            BufferedReader(InputStreamReader(input, StandardCharsets.UTF_8)).use { it.readText() }
        }.orEmpty()

        val json = runCatching { JSONObject(bodyText) }.getOrNull() ?: return null

        if (status in 200..299) {
            val userObj = json.optJSONObject("user") ?: return null
            val token = json.optString("token", "")
            val rawRole = userObj.optString("role", "user")
            val mappedRole = mapPortalRoleToSchoolRole(rawRole)
            val uid = userObj.optString("id", identifier).ifBlank { identifier }
            val displayName = userObj.optString("full_name", identifier).ifBlank { identifier }
            val username = userObj.optString("phone_or_email", identifier).ifBlank { identifier }
            Result.success(
                SchoolAccountSession(
                    uid = uid,
                    username = username,
                    displayName = displayName,
                    role = mappedRole,
                    authToken = token,
                    source = SchoolAccountSession.SOURCE_API,
                ),
            )
        } else if (status == 401 || status == 403 || status == 400) {
            val errMsg = json.optString("error", "").ifBlank {
                "Username/Email atau kata sandi salah."
            }
            Result.failure(IllegalArgumentException(errMsg))
        } else {
            // 404/5xx means backend API is unavailable on this host -> allow local fallback
            null
        }
    } catch (_: Exception) {
        null
    } finally {
        conn.disconnect()
    }
}

private fun mapPortalRoleToSchoolRole(rawRole: String): SchoolRole {
    return when (rawRole.trim().lowercase()) {
        "admin", "admin_sekolah" -> SchoolRole.ADMIN_SEKOLAH
        "kepala_sekolah", "kepsek", "principal" -> SchoolRole.KEPALA_SEKOLAH
        "guru", "tppk_piket", "guru_tppk", "teacher" -> SchoolRole.GURU_TPPK
        else -> SchoolRole.PELAPOR
    }
}
