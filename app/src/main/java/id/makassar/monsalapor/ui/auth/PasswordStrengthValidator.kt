package id.makassar.monsalapor.ui.auth

const val MIN_PASSWORD_LENGTH = 8

enum class PasswordStrengthLevel {
    EMPTY,
    WEAK,
    FAIR,
    GOOD,
    STRONG,
}

data class PasswordStrengthState(
    val hasMinLength: Boolean = false,
    val hasDigit: Boolean = false,
    val hasSpecialChar: Boolean = false,
    val hasMixedCase: Boolean = false,
    val score: Int = 0,
    val level: PasswordStrengthLevel = PasswordStrengthLevel.EMPTY,
    val isValid: Boolean = false,
)

private val PASSWORD_DIGIT_REGEX = Regex("\\d")
private val PASSWORD_SPECIAL_CHAR_REGEX = Regex("[^A-Za-z0-9\\s]")
private val PASSWORD_UPPER_REGEX = Regex("[A-Z]")
private val PASSWORD_LOWER_REGEX = Regex("[a-z]")

/**
 * Evaluates password strength in real time based on:
 * - Minimum length (>= 8 characters)
 * - At least one digit (0-9)
 * - At least one special character (non-alphanumeric, non-whitespace)
 * - Bonus strength for mixed uppercase & lowercase letters or length >= 12
 */
fun evaluatePasswordStrength(password: String): PasswordStrengthState {
    if (password.isEmpty()) {
        return PasswordStrengthState()
    }

    val hasMinLength = password.length >= MIN_PASSWORD_LENGTH
    val hasDigit = PASSWORD_DIGIT_REGEX.containsMatchIn(password)
    val hasSpecialChar = PASSWORD_SPECIAL_CHAR_REGEX.containsMatchIn(password)
    val hasMixedCase = PASSWORD_UPPER_REGEX.containsMatchIn(password) &&
        PASSWORD_LOWER_REGEX.containsMatchIn(password)

    val requiredMetCount = listOf(hasMinLength, hasDigit, hasSpecialChar).count { it }
    val isValid = hasMinLength && hasDigit && hasSpecialChar

    val (score, level) = when {
        isValid && (hasMixedCase || password.length >= 12) -> 4 to PasswordStrengthLevel.STRONG
        isValid -> 3 to PasswordStrengthLevel.GOOD
        requiredMetCount == 2 -> 2 to PasswordStrengthLevel.FAIR
        else -> 1 to PasswordStrengthLevel.WEAK
    }

    return PasswordStrengthState(
        hasMinLength = hasMinLength,
        hasDigit = hasDigit,
        hasSpecialChar = hasSpecialChar,
        hasMixedCase = hasMixedCase,
        score = score,
        level = level,
        isValid = isValid,
    )
}
