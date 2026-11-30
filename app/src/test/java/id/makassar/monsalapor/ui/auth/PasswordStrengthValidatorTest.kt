package id.makassar.monsalapor.ui.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PasswordStrengthValidatorTest {

    @Test
    fun emptyPassword_returnsEmptyStateAndInvalid() {
        val state = evaluatePasswordStrength("")
        assertEquals(PasswordStrengthLevel.EMPTY, state.level)
        assertEquals(0, state.score)
        assertFalse(state.isValid)
        assertFalse(state.hasMinLength)
        assertFalse(state.hasDigit)
        assertFalse(state.hasSpecialChar)
    }

    @Test
    fun shortPassword_missingLengthDigitAndSpecial_isWeakAndInvalid() {
        val state = evaluatePasswordStrength("abcde")
        assertEquals(PasswordStrengthLevel.WEAK, state.level)
        assertEquals(1, state.score)
        assertFalse(state.isValid)
        assertFalse(state.hasMinLength)
        assertFalse(state.hasDigit)
        assertFalse(state.hasSpecialChar)
    }

    @Test
    fun meetsTwoCriteria_missingSpecialChar_isFairAndInvalid() {
        val state = evaluatePasswordStrength("monsa2026")
        assertEquals(PasswordStrengthLevel.FAIR, state.level)
        assertEquals(2, state.score)
        assertTrue(state.hasMinLength)
        assertTrue(state.hasDigit)
        assertFalse(state.hasSpecialChar)
        assertFalse(state.isValid)
    }

    @Test
    fun whitespaceAlone_doesNotCountAsSpecialCharacter() {
        val state = evaluatePasswordStrength("monsa 2026")
        assertFalse(state.hasSpecialChar)
        assertFalse(state.isValid)
    }

    @Test
    fun meetsLengthDigitAndSpecial_lowercaseOnly_isGoodAndValid() {
        val state = evaluatePasswordStrength("monsa2026!")
        assertEquals(PasswordStrengthLevel.GOOD, state.level)
        assertEquals(3, state.score)
        assertTrue(state.hasMinLength)
        assertTrue(state.hasDigit)
        assertTrue(state.hasSpecialChar)
        assertFalse(state.hasMixedCase)
        assertTrue(state.isValid)
    }

    @Test
    fun meetsAllRequiredPlusMixedCase_isStrongAndValid() {
        val state = evaluatePasswordStrength("Monsa2026!")
        assertEquals(PasswordStrengthLevel.STRONG, state.level)
        assertEquals(4, state.score)
        assertTrue(state.hasMinLength)
        assertTrue(state.hasDigit)
        assertTrue(state.hasSpecialChar)
        assertTrue(state.hasMixedCase)
        assertTrue(state.isValid)
    }
}
