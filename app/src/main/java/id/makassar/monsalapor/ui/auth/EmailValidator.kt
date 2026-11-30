package id.makassar.monsalapor.ui.auth

const val DEFAULT_ADMIN_USERNAME = "admin"

/**
 * Real-time validation status for login and recovery email fields.
 */
enum class EmailValidationStatus {
    EMPTY,
    CONTAINS_SPACES,
    MISSING_AT,
    INVALID_DOMAIN,
    INVALID_FORMAT,
    VALID,
    ;

    val isInvalid: Boolean
        get() = this != EMPTY && this != VALID

    val isValid: Boolean
        get() = this == VALID
}

private val STRICT_EMAIL_REGEX =
    Regex("^[A-Za-z0-9+_.-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}$")

/**
 * Returns true when the login identifier is the default school Admin username ("admin").
 */
fun isDefaultAdminUsername(rawInput: String): Boolean {
    return rawInput.trim().equals(DEFAULT_ADMIN_USERNAME, ignoreCase = true)
}

/**
 * Real-time validator for the login field:
 * - Accepts the default Admin username ("admin") without requiring an email address.
 * - Requires a valid registered email format for all other roles (Orang Tua, Siswa, Guru/TPPK, Kepsek, Masyarakat Umum).
 */
fun validateLoginIdentifierRealtime(rawInput: String): EmailValidationStatus {
    if (rawInput.isBlank()) return EmailValidationStatus.EMPTY
    if (isDefaultAdminUsername(rawInput)) return EmailValidationStatus.VALID
    return validateEmailRealtime(rawInput)
}

/**
 * Evaluates an email string in real time as the user types, returning an
 * actionable status before the user submits the form.
 */
fun validateEmailRealtime(rawEmail: String): EmailValidationStatus {
    if (rawEmail.isBlank()) return EmailValidationStatus.EMPTY

    val trimmed = rawEmail.trim()
    if (trimmed.any { it.isWhitespace() }) {
        return EmailValidationStatus.CONTAINS_SPACES
    }

    val atIndex = trimmed.indexOf('@')
    if (atIndex <= 0) {
        return EmailValidationStatus.MISSING_AT
    }

    val localPart = trimmed.substring(0, atIndex)
    val domainPart = trimmed.substring(atIndex + 1)

    if (domainPart.contains('@') || localPart.startsWith('.') || localPart.endsWith('.') || localPart.contains("..")) {
        return EmailValidationStatus.INVALID_FORMAT
    }

    if (domainPart.isEmpty() || !domainPart.contains('.') || domainPart.startsWith('.') || domainPart.endsWith('.') || domainPart.contains("..")) {
        return EmailValidationStatus.INVALID_DOMAIN
    }

    val tld = domainPart.substringAfterLast('.')
    if (tld.length < 2 || !tld.all { it.isLetter() }) {
        return EmailValidationStatus.INVALID_DOMAIN
    }

    return if (STRICT_EMAIL_REGEX.matches(trimmed)) {
        EmailValidationStatus.VALID
    } else {
        EmailValidationStatus.INVALID_FORMAT
    }
}
