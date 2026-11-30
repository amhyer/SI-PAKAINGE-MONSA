package id.makassar.monsalapor.ui.auth

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import id.makassar.monsalapor.R
import id.makassar.monsalapor.ui.theme.LocalMonsaExtendedColors

@Composable
fun RegistrationPasswordField(
    password: String,
    onPasswordChange: (String) -> Unit,
    strengthState: PasswordStrengthState,
    modifier: Modifier = Modifier,
    isError: Boolean = false,
) {
    var passwordVisible by remember { mutableStateOf(false) }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        OutlinedTextField(
            value = password,
            onValueChange = onPasswordChange,
            label = { Text(stringResource(R.string.auth_register_password_label)) },
            placeholder = { Text(stringResource(R.string.auth_register_password_placeholder)) },
            leadingIcon = {
                Icon(
                    imageVector = Icons.Rounded.Lock,
                    contentDescription = null,
                )
            },
            trailingIcon = {
                IconButton(
                    onClick = { passwordVisible = !passwordVisible },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("auth_register_password_toggle"),
                ) {
                    Icon(
                        imageVector = if (passwordVisible) {
                            Icons.Rounded.VisibilityOff
                        } else {
                            Icons.Rounded.Visibility
                        },
                        contentDescription = stringResource(
                            if (passwordVisible) {
                                R.string.auth_password_hide_cd
                            } else {
                                R.string.auth_password_show_cd
                            },
                        ),
                    )
                }
            },
            visualTransformation = if (passwordVisible) {
                VisualTransformation.None
            } else {
                PasswordVisualTransformation()
            },
            singleLine = true,
            isError = isError,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Password,
                capitalization = KeyboardCapitalization.None,
                autoCorrectEnabled = false,
            ),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("auth_register_password_input"),
        )

        PasswordStrengthMeter(
            state = strengthState,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
fun PasswordStrengthMeter(
    state: PasswordStrengthState,
    modifier: Modifier = Modifier,
) {
    val extendedColors = LocalMonsaExtendedColors.current
    val activeColor = when (state.level) {
        PasswordStrengthLevel.EMPTY -> MaterialTheme.colorScheme.outline
        PasswordStrengthLevel.WEAK -> MaterialTheme.colorScheme.error
        PasswordStrengthLevel.FAIR -> MaterialTheme.colorScheme.tertiary
        PasswordStrengthLevel.GOOD -> MaterialTheme.colorScheme.secondary
        PasswordStrengthLevel.STRONG -> extendedColors.success
    }
    val animatedActiveColor by animateColorAsState(
        targetValue = activeColor,
        animationSpec = tween(durationMillis = 220),
        label = "password_strength_color",
    )

    val strengthLabel = when (state.level) {
        PasswordStrengthLevel.EMPTY -> stringResource(R.string.pw_strength_empty)
        PasswordStrengthLevel.WEAK -> stringResource(R.string.pw_strength_weak)
        PasswordStrengthLevel.FAIR -> stringResource(R.string.pw_strength_fair)
        PasswordStrengthLevel.GOOD -> stringResource(R.string.pw_strength_good)
        PasswordStrengthLevel.STRONG -> stringResource(R.string.pw_strength_strong)
    }
    val meterCd = stringResource(R.string.pw_strength_meter_cd, strengthLabel, state.score)

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
        border = BorderStroke(
            width = 1.dp,
            color = if (state.level == PasswordStrengthLevel.EMPTY) {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
            } else {
                animatedActiveColor.copy(alpha = 0.55f)
            },
        ),
        modifier = modifier.testTag("password_strength_card"),
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Shield,
                        contentDescription = null,
                        tint = animatedActiveColor,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = stringResource(R.string.pw_strength_title),
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }

                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = animatedActiveColor.copy(alpha = 0.14f),
                    border = BorderStroke(1.dp, animatedActiveColor.copy(alpha = 0.45f)),
                ) {
                    Text(
                        text = strengthLabel,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (state.level == PasswordStrengthLevel.EMPTY) {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        } else {
                            animatedActiveColor
                        },
                        modifier = Modifier
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                            .testTag("password_strength_label"),
                    )
                }
            }

            // 4-segment visual strength meter bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics {
                        contentDescription = meterCd
                        progressBarRangeInfo = ProgressBarRangeInfo(
                            current = state.score.toFloat(),
                            range = 0f..4f,
                            steps = 3,
                        )
                    }
                    .testTag("password_strength_meter"),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                for (segmentIndex in 1..4) {
                    val isFilled = state.score >= segmentIndex
                    val segmentColor by animateColorAsState(
                        targetValue = if (isFilled) {
                            animatedActiveColor
                        } else {
                            MaterialTheme.colorScheme.outline.copy(alpha = 0.28f)
                        },
                        animationSpec = tween(durationMillis = 200),
                        label = "strength_segment_$segmentIndex",
                    )
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(6.dp)
                            .clip(RoundedCornerShape(999.dp))
                            .background(segmentColor),
                    )
                }
            }

            // Real-time criteria checklist
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                PasswordRuleItem(
                    label = stringResource(R.string.pw_rule_min_length, MIN_PASSWORD_LENGTH),
                    met = state.hasMinLength,
                    metColor = extendedColors.success,
                    modifier = Modifier.testTag("pw_rule_length"),
                )
                PasswordRuleItem(
                    label = stringResource(R.string.pw_rule_digit),
                    met = state.hasDigit,
                    metColor = extendedColors.success,
                    modifier = Modifier.testTag("pw_rule_digit"),
                )
                PasswordRuleItem(
                    label = stringResource(R.string.pw_rule_special_char),
                    met = state.hasSpecialChar,
                    metColor = extendedColors.success,
                    modifier = Modifier.testTag("pw_rule_special"),
                )
                PasswordRuleItem(
                    label = stringResource(R.string.pw_rule_mixed_case),
                    met = state.hasMixedCase,
                    metColor = extendedColors.success,
                    modifier = Modifier.testTag("pw_rule_mixed_case"),
                )
            }
        }
    }
}

@Composable
private fun PasswordRuleItem(
    label: String,
    met: Boolean,
    metColor: Color,
    modifier: Modifier = Modifier,
) {
    val tint by animateColorAsState(
        targetValue = if (met) metColor else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
        animationSpec = tween(durationMillis = 180),
        label = "pw_rule_tint",
    )
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = if (met) {
                Icons.Rounded.CheckCircle
            } else {
                Icons.Rounded.RadioButtonUnchecked
            },
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(15.dp),
        )
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = if (met) FontWeight.SemiBold else FontWeight.Normal,
            color = if (met) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
