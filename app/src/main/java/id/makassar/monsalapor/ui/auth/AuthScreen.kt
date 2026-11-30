package id.makassar.monsalapor.ui.auth

import android.content.Context
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.AlternateEmail
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockReset
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.TimerOff
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import id.makassar.monsalapor.R
import id.makassar.monsalapor.config.MonsaEnvironment
import id.makassar.monsalapor.firebase.PasswordResetResult
import id.makassar.monsalapor.firebase.attemptAutoSignIn
import id.makassar.monsalapor.firebase.onGoogleSignInClicked
import id.makassar.monsalapor.firebase.sendSecurePasswordResetEmail
import id.makassar.monsalapor.ui.AccessibilityTriggerButton
import id.makassar.monsalapor.ui.AccessibilityUiState
import id.makassar.monsalapor.ui.theme.LocalMonsaExtendedColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private enum class AuthTabMode {
    REGISTERED_LOGIN,
    GOOGLE_REGISTER,
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AuthScreen(
    a11yState: AccessibilityUiState,
    onOpenA11yPanel: () -> Unit,
    onAuthSuccess: (preferredDisplayName: String?, preferredRoleLabel: String?) -> Unit,
    onSchoolAccountLoginSuccess: (SchoolAccountSession) -> Unit,
    modifier: Modifier = Modifier,
    sessionTimeoutNotice: String? = null,
    onDismissSessionTimeoutNotice: () -> Unit = {},
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var activeTab by rememberSaveable { mutableStateOf(AuthTabMode.REGISTERED_LOGIN) }
    var registeredEmail by rememberSaveable { mutableStateOf("") }
    val loginEmailStatus = remember(registeredEmail) {
        validateLoginIdentifierRealtime(registeredEmail)
    }
    val extendedColors = LocalMonsaExtendedColors.current
    var loginPassword by remember { mutableStateOf("") }
    var loginPasswordVisible by remember { mutableStateOf(false) }
    var registerFullName by rememberSaveable { mutableStateOf("") }
    var registerPassword by remember { mutableStateOf("") }
    var nonParentConfirmed by rememberSaveable { mutableStateOf(false) }
    val registerPasswordStrength = remember(registerPassword) {
        evaluatePasswordStrength(registerPassword)
    }
    val parentLabel = stringResource(R.string.auth_register_role_parent)
    val studentLabel = stringResource(R.string.auth_register_role_student)
    val communityLabel = stringResource(R.string.auth_register_role_community)
    var selectedRoleLabel by rememberSaveable { mutableStateOf(parentLabel) }

    var isLoading by remember { mutableStateOf(false) }
    var isSchoolLoginLoading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showForgotPasswordDialog by rememberSaveable { mutableStateOf(false) }
    var showPrivacyPolicyDialog by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        attemptAutoSignIn(
            context = context,
            credentialManager = credentialManager,
            onAuthSuccess = {
                onAuthSuccess(null, null)
            },
            onUnauthenticated = { /* Keep auth form ready */ },
            scope = scope,
        )
    }

    val headerTitleColor = if (a11yState.highContrastEnabled) {
        MaterialTheme.colorScheme.primary
    } else {
        MaterialTheme.colorScheme.onPrimary
    }
    val headerSubtitleColor = if (a11yState.highContrastEnabled) {
        MaterialTheme.colorScheme.onBackground
    } else {
        MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.9f)
    }
    val screenBackgroundModifier = if (a11yState.highContrastEnabled) {
        Modifier.background(MaterialTheme.colorScheme.background)
    } else {
        Modifier.background(
            Brush.verticalGradient(
                colors = listOf(
                    MaterialTheme.colorScheme.primary,
                    MaterialTheme.colorScheme.primaryContainer,
                    MaterialTheme.colorScheme.background,
                ),
            ),
        )
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .then(screenBackgroundModifier)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding(),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 520.dp)
                .align(Alignment.Center)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surface,
                border = if (a11yState.highContrastEnabled) {
                    BorderStroke(1.5.dp, MaterialTheme.colorScheme.outline)
                } else {
                    null
                },
                shadowElevation = 6.dp,
            ) {
                Box(
                    modifier = Modifier.size(68.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = Icons.Rounded.School,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(38.dp),
                    )
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            Text(
                text = stringResource(R.string.app_name),
                style = MaterialTheme.typography.titleLarge,
                color = headerTitleColor,
                textAlign = TextAlign.Center,
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = stringResource(R.string.school_subtitle),
                style = MaterialTheme.typography.bodyMedium,
                color = headerSubtitleColor,
                textAlign = TextAlign.Center,
            )

            Spacer(modifier = Modifier.height(20.dp))

            Surface(
                shape = RoundedCornerShape(28.dp),
                color = MaterialTheme.colorScheme.surface,
                shadowElevation = 8.dp,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    // 2-Tab Segmented Selector: Masuk Akun Terdaftar | Daftar dengan Google
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(4.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            AuthModeTabButton(
                                label = stringResource(R.string.auth_tab_login),
                                icon = Icons.AutoMirrored.Rounded.Login,
                                selected = activeTab == AuthTabMode.REGISTERED_LOGIN,
                                onClick = {
                                    errorMessage = null
                                    loginPasswordVisible = false
                                    activeTab = AuthTabMode.REGISTERED_LOGIN
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("auth_tab_login"),
                            )
                            AuthModeTabButton(
                                label = stringResource(R.string.auth_tab_register),
                                icon = Icons.Rounded.PersonAdd,
                                selected = activeTab == AuthTabMode.GOOGLE_REGISTER,
                                onClick = {
                                    errorMessage = null
                                    loginPasswordVisible = false
                                    activeTab = AuthTabMode.GOOGLE_REGISTER
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("auth_tab_register"),
                            )
                        }
                    }

                    if (!sessionTimeoutNotice.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            border = BorderStroke(
                                1.dp,
                                MaterialTheme.colorScheme.tertiary.copy(alpha = 0.55f),
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("auth_session_timeout_banner"),
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.TimerOff,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onTertiaryContainer,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = sessionTimeoutNotice,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Medium,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer,
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }

                    if (errorMessage != null) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.error.copy(alpha = 0.12f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.4f)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("auth_error_banner"),
                        ) {
                            Text(
                                text = errorMessage.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                                modifier = Modifier.padding(12.dp),
                            )
                        }
                    }

                    AnimatedContent(
                        targetState = activeTab,
                        label = "auth_tab_transition",
                    ) { mode ->
                        when (mode) {
                            AuthTabMode.REGISTERED_LOGIN -> {
                                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Text(
                                        text = stringResource(R.string.auth_title),
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )

                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.35f)),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("auth_admin_provisioned_notice"),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.AdminPanelSettings,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.secondary,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Text(
                                                text = stringResource(R.string.auth_admin_provisioned_banner),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSecondaryContainer,
                                            )
                                        }
                                    }

                                    Text(
                                        text = stringResource(R.string.auth_registered_email_helper),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )

                                    val loginEmailErrorText = emailValidationErrorText(loginEmailStatus)
                                    OutlinedTextField(
                                        value = registeredEmail,
                                        onValueChange = {
                                            registeredEmail = it
                                            errorMessage = null
                                            if (!sessionTimeoutNotice.isNullOrBlank()) {
                                                onDismissSessionTimeoutNotice()
                                            }
                                        },
                                        label = { Text(stringResource(R.string.auth_registered_email_label)) },
                                        placeholder = { Text(stringResource(R.string.auth_registered_email_placeholder)) },
                                        leadingIcon = {
                                            Icon(
                                                imageVector = Icons.Rounded.AlternateEmail,
                                                contentDescription = null,
                                            )
                                        },
                                        trailingIcon = {
                                            when {
                                                loginEmailStatus.isInvalid -> {
                                                    Icon(
                                                        imageVector = Icons.Rounded.ErrorOutline,
                                                        contentDescription = stringResource(R.string.auth_email_invalid_cd),
                                                        tint = MaterialTheme.colorScheme.error,
                                                        modifier = Modifier.testTag("auth_registered_email_error_icon"),
                                                    )
                                                }
                                                loginEmailStatus.isValid -> {
                                                    Icon(
                                                        imageVector = Icons.Rounded.CheckCircle,
                                                        contentDescription = stringResource(R.string.auth_email_valid_cd),
                                                        tint = extendedColors.success,
                                                        modifier = Modifier.testTag("auth_registered_email_valid_icon"),
                                                    )
                                                }
                                            }
                                        },
                                        isError = loginEmailStatus.isInvalid,
                                        supportingText = if (loginEmailErrorText != null) {
                                            {
                                                Text(
                                                    text = loginEmailErrorText,
                                                    color = MaterialTheme.colorScheme.error,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    modifier = Modifier.testTag("auth_registered_email_error"),
                                                )
                                            }
                                        } else {
                                            null
                                        },
                                        singleLine = true,
                                        keyboardOptions = KeyboardOptions(
                                            keyboardType = KeyboardType.Email,
                                            capitalization = KeyboardCapitalization.None,
                                            autoCorrectEnabled = false,
                                        ),
                                        shape = RoundedCornerShape(16.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("auth_registered_email_input"),
                                    )

                                    OutlinedTextField(
                                        value = loginPassword,
                                        onValueChange = {
                                            loginPassword = it
                                            errorMessage = null
                                        },
                                        label = { Text(stringResource(R.string.auth_login_password_label)) },
                                        placeholder = { Text(stringResource(R.string.auth_login_password_placeholder)) },
                                        leadingIcon = {
                                            Icon(
                                                imageVector = Icons.Rounded.Lock,
                                                contentDescription = null,
                                            )
                                        },
                                        trailingIcon = {
                                            IconToggleButton(
                                                checked = loginPasswordVisible,
                                                onCheckedChange = { loginPasswordVisible = it },
                                                modifier = Modifier
                                                    .minimumInteractiveComponentSize()
                                                    .testTag("auth_login_password_toggle"),
                                            ) {
                                                Icon(
                                                    imageVector = if (loginPasswordVisible) {
                                                        Icons.Rounded.VisibilityOff
                                                    } else {
                                                        Icons.Rounded.Visibility
                                                    },
                                                    contentDescription = stringResource(
                                                        if (loginPasswordVisible) {
                                                            R.string.auth_password_hide_cd
                                                        } else {
                                                            R.string.auth_password_show_cd
                                                        },
                                                    ),
                                                    tint = if (loginPasswordVisible) {
                                                        MaterialTheme.colorScheme.primary
                                                    } else {
                                                        MaterialTheme.colorScheme.onSurfaceVariant
                                                    },
                                                )
                                            }
                                        },
                                        visualTransformation = if (loginPasswordVisible) {
                                            VisualTransformation.None
                                        } else {
                                            PasswordVisualTransformation()
                                        },
                                        singleLine = true,
                                        keyboardOptions = KeyboardOptions(
                                            keyboardType = KeyboardType.Password,
                                            capitalization = KeyboardCapitalization.None,
                                            autoCorrectEnabled = false,
                                        ),
                                        shape = RoundedCornerShape(16.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("auth_login_password_input"),
                                    )

                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.End,
                                    ) {
                                        TextButton(
                                            onClick = { showForgotPasswordDialog = true },
                                            modifier = Modifier
                                                .minimumInteractiveComponentSize()
                                                .testTag("auth_forgot_password_button"),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.LockReset,
                                                contentDescription = null,
                                                modifier = Modifier.size(16.dp),
                                            )
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text(
                                                text = stringResource(R.string.auth_forgot_password_action),
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.SemiBold,
                                            )
                                        }
                                    }

                                    Button(
                                        onClick = {
                                            val trimmedEmail = registeredEmail.trim()
                                            if (trimmedEmail.isEmpty()) {
                                                errorMessage = context.getString(R.string.auth_login_email_required)
                                                return@Button
                                            }
                                            val currentEmailStatus = validateLoginIdentifierRealtime(trimmedEmail)
                                            if (!currentEmailStatus.isValid) {
                                                errorMessage = emailValidationErrorString(context, currentEmailStatus)
                                                return@Button
                                            }
                                            if (loginPassword.isBlank()) {
                                                errorMessage = context.getString(R.string.auth_login_password_required)
                                                return@Button
                                            }
                                            if (loginPassword.length < 6) {
                                                errorMessage = context.getString(R.string.auth_login_password_min_error)
                                                return@Button
                                            }
                                            errorMessage = null
                                            isSchoolLoginLoading = true
                                            val passwordSnapshot = loginPassword
                                            scope.launch {
                                                val result = authenticateSchoolAccount(
                                                    rawIdentifier = trimmedEmail,
                                                    password = passwordSnapshot,
                                                )
                                                isSchoolLoginLoading = false
                                                result.onSuccess { session ->
                                                    loginPassword = ""
                                                    loginPasswordVisible = false
                                                    onSchoolAccountLoginSuccess(session)
                                                }.onFailure { err ->
                                                    errorMessage = err.message
                                                        ?: context.getString(R.string.auth_login_password_required)
                                                }
                                            }
                                        },
                                        enabled = !isLoading && !isSchoolLoginLoading,
                                        shape = RoundedCornerShape(16.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = MaterialTheme.colorScheme.primary,
                                            contentColor = MaterialTheme.colorScheme.onPrimary,
                                        ),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(52.dp)
                                            .testTag("school_account_sign_in_button"),
                                    ) {
                                        if (isSchoolLoginLoading) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(20.dp),
                                                color = MaterialTheme.colorScheme.onPrimary,
                                                strokeWidth = 2.dp,
                                            )
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Text(
                                                text = stringResource(R.string.auth_signing_in_school),
                                                style = MaterialTheme.typography.labelLarge,
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.AutoMirrored.Rounded.Login,
                                                contentDescription = null,
                                                modifier = Modifier.size(20.dp),
                                            )
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Text(
                                                text = stringResource(R.string.auth_sign_in_registered),
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                    }

                                    if (!MonsaEnvironment.isDemoDisabled) {
                                        Text(
                                            text = stringResource(R.string.auth_school_default_hint),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.testTag("auth_school_default_hint"),
                                        )
                                    }

                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 2.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    ) {
                                        HorizontalDivider(
                                            modifier = Modifier.weight(1f),
                                            color = MaterialTheme.colorScheme.outlineVariant,
                                        )
                                        Text(
                                            text = stringResource(R.string.auth_or_google_divider),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        HorizontalDivider(
                                            modifier = Modifier.weight(1f),
                                            color = MaterialTheme.colorScheme.outlineVariant,
                                        )
                                    }

                                    OutlinedButton(
                                        onClick = {
                                            val trimmedEmail = registeredEmail.trim()
                                            val expectedGoogleEmail = if (
                                                trimmedEmail.isNotEmpty() &&
                                                !isDefaultAdminUsername(trimmedEmail) &&
                                                validateEmailRealtime(trimmedEmail).isValid
                                            ) {
                                                trimmedEmail
                                            } else {
                                                null
                                            }
                                            errorMessage = null
                                            isLoading = true
                                            onGoogleSignInClicked(
                                                context = context,
                                                credentialManager = credentialManager,
                                                onAuthSuccess = {
                                                    loginPassword = ""
                                                    loginPasswordVisible = false
                                                    isLoading = false
                                                    onAuthSuccess(null, null)
                                                },
                                                onAuthError = { msg ->
                                                    isLoading = false
                                                    errorMessage = msg
                                                },
                                                scope = scope,
                                                onAuthCancelled = {
                                                    isLoading = false
                                                },
                                                preferAuthorizedAccounts = true,
                                                expectedEmail = expectedGoogleEmail,
                                            )
                                        },
                                        enabled = !isLoading && !isSchoolLoginLoading,
                                        shape = RoundedCornerShape(16.dp),
                                        border = BorderStroke(
                                            1.dp,
                                            MaterialTheme.colorScheme.primary.copy(alpha = 0.55f),
                                        ),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(50.dp)
                                            .testTag("google_sign_in_button"),
                                    ) {
                                        if (isLoading) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(18.dp),
                                                color = MaterialTheme.colorScheme.primary,
                                                strokeWidth = 2.dp,
                                            )
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Text(
                                                text = stringResource(R.string.auth_signing_in),
                                                style = MaterialTheme.typography.labelLarge,
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Rounded.CloudDone,
                                                contentDescription = null,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = stringResource(R.string.auth_sign_in_google),
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.SemiBold,
                                            )
                                        }
                                    }

                                    FeatureHighlightRow(
                                        icon = Icons.Rounded.VerifiedUser,
                                        text = stringResource(R.string.auth_security_note),
                                    )
                                }
                            }

                            AuthTabMode.GOOGLE_REGISTER -> {
                                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Text(
                                        text = stringResource(R.string.auth_register_non_parent_title),
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface,
                                    )

                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.14f),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.tertiary.copy(alpha = 0.45f)),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("auth_register_non_parent_banner"),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Info,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.tertiary,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Text(
                                                text = stringResource(R.string.auth_register_non_parent_notice),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurface,
                                            )
                                        }
                                    }

                                    OutlinedTextField(
                                        value = registerFullName,
                                        onValueChange = { registerFullName = it },
                                        label = { Text(stringResource(R.string.auth_register_name_label)) },
                                        placeholder = { Text(stringResource(R.string.auth_register_name_placeholder)) },
                                        leadingIcon = {
                                            Icon(
                                                imageVector = Icons.Rounded.Person,
                                                contentDescription = null,
                                            )
                                        },
                                        singleLine = true,
                                        keyboardOptions = KeyboardOptions(
                                            capitalization = KeyboardCapitalization.Words,
                                        ),
                                        shape = RoundedCornerShape(16.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("auth_register_name_input"),
                                    )

                                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(
                                            text = stringResource(R.string.auth_register_category_label),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        FlowRow(
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalArrangement = Arrangement.spacedBy(6.dp),
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            listOf(
                                                parentLabel to "parent",
                                                studentLabel to "student",
                                                communityLabel to "community",
                                            ).forEach { (roleText, tagKey) ->
                                                FilterChip(
                                                    selected = selectedRoleLabel == roleText,
                                                    onClick = { selectedRoleLabel = roleText },
                                                    label = {
                                                        Text(
                                                            text = roleText,
                                                            style = MaterialTheme.typography.labelMedium,
                                                        )
                                                    },
                                                    colors = FilterChipDefaults.filterChipColors(
                                                        selectedContainerColor = MaterialTheme.colorScheme.primary,
                                                        selectedLabelColor = MaterialTheme.colorScheme.onPrimary,
                                                    ),
                                                    modifier = Modifier
                                                        .heightIn(min = 48.dp)
                                                        .testTag("auth_register_role_$tagKey"),
                                                )
                                            }
                                        }
                                    }

                                    RegistrationPasswordField(
                                        password = registerPassword,
                                        onPasswordChange = {
                                            registerPassword = it
                                            errorMessage = null
                                        },
                                        strengthState = registerPasswordStrength,
                                        isError = registerPassword.isNotEmpty() && !registerPasswordStrength.isValid,
                                    )

                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                                        border = BorderStroke(
                                            width = 1.dp,
                                            color = if (nonParentConfirmed) {
                                                MaterialTheme.colorScheme.secondary
                                            } else {
                                                MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
                                            },
                                        ),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                nonParentConfirmed = !nonParentConfirmed
                                                errorMessage = null
                                            }
                                            .testTag("auth_register_non_parent_checkbox_row"),
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 8.dp, vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        ) {
                                            Checkbox(
                                                checked = nonParentConfirmed,
                                                onCheckedChange = {
                                                    nonParentConfirmed = it
                                                    errorMessage = null
                                                },
                                                modifier = Modifier
                                                    .minimumInteractiveComponentSize()
                                                    .testTag("auth_register_non_parent_checkbox"),
                                            )
                                            Text(
                                                text = stringResource(R.string.auth_register_non_parent_checkbox),
                                                style = MaterialTheme.typography.bodySmall,
                                                fontWeight = FontWeight.Medium,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.padding(end = 6.dp),
                                            )
                                        }
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top,
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.CloudDone,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Text(
                                                text = stringResource(R.string.auth_register_sop_note),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurface,
                                            )
                                        }
                                    }

                                    Button(
                                        onClick = {
                                            if (!nonParentConfirmed) {
                                                errorMessage = context.getString(R.string.auth_register_non_parent_required_error)
                                                return@Button
                                            }
                                            if (registerPassword.isNotEmpty() && !registerPasswordStrength.isValid) {
                                                errorMessage = context.getString(R.string.auth_register_password_weak_error)
                                                return@Button
                                            }
                                            errorMessage = null
                                            isLoading = true
                                            val chosenName = registerFullName.trim().takeIf { it.isNotEmpty() }
                                            val chosenRole = "$selectedRoleLabel (Non-Orang Tua Siswa)"
                                            onGoogleSignInClicked(
                                                context = context,
                                                credentialManager = credentialManager,
                                                onAuthSuccess = {
                                                    registerPassword = ""
                                                    isLoading = false
                                                    onAuthSuccess(chosenName, chosenRole)
                                                },
                                                onAuthError = { msg ->
                                                    isLoading = false
                                                    errorMessage = msg
                                                },
                                                scope = scope,
                                                onAuthCancelled = {
                                                    isLoading = false
                                                },
                                                preferAuthorizedAccounts = false,
                                                expectedEmail = null,
                                            )
                                        },
                                        enabled = !isLoading && nonParentConfirmed,
                                        shape = RoundedCornerShape(16.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = MaterialTheme.colorScheme.secondary,
                                            contentColor = MaterialTheme.colorScheme.onSecondary,
                                        ),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(52.dp)
                                            .testTag("google_register_button"),
                                    ) {
                                        if (isLoading) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(20.dp),
                                                color = MaterialTheme.colorScheme.onSecondary,
                                                strokeWidth = 2.dp,
                                            )
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Text(
                                                text = stringResource(R.string.auth_signing_in),
                                                style = MaterialTheme.typography.labelLarge,
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Rounded.PersonAdd,
                                                contentDescription = null,
                                                modifier = Modifier.size(20.dp),
                                            )
                                            Spacer(modifier = Modifier.width(10.dp))
                                            Text(
                                                text = stringResource(R.string.auth_register_google_button),
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            AccessibilityTriggerButton(
                activeCount = a11yState.activeCount,
                onClick = onOpenA11yPanel,
            )

            Spacer(modifier = Modifier.height(6.dp))

            TextButton(
                onClick = { showPrivacyPolicyDialog = true },
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("auth_privacy_policy_button"),
            ) {
                Icon(
                    imageVector = Icons.Rounded.VerifiedUser,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = stringResource(R.string.privacy_policy_action),
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }

    if (showForgotPasswordDialog) {
        ForgotPasswordDialog(
            initialEmail = if (isDefaultAdminUsername(registeredEmail)) "" else registeredEmail,
            onDismiss = { showForgotPasswordDialog = false },
        )
    }

    if (showPrivacyPolicyDialog) {
        PrivacyPolicyDialog(
            onDismiss = { showPrivacyPolicyDialog = false },
        )
    }
}

@Composable
private fun ForgotPasswordDialog(
    initialEmail: String,
    onDismiss: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val extendedColors = LocalMonsaExtendedColors.current
    var emailInput by rememberSaveable { mutableStateOf(initialEmail.trim()) }
    val recoveryEmailStatus = remember(emailInput) { validateEmailRealtime(emailInput) }
    val recoveryEmailErrorText = emailValidationErrorText(recoveryEmailStatus)
    var isSending by remember { mutableStateOf(false) }
    var feedbackMessage by remember { mutableStateOf<String?>(null) }
    var isSuccess by remember { mutableStateOf(false) }
    var cooldownSeconds by rememberSaveable { mutableIntStateOf(0) }

    LaunchedEffect(cooldownSeconds) {
        if (cooldownSeconds > 0) {
            delay(1_000L)
            cooldownSeconds -= 1
        }
    }

    fun submitPasswordReset() {
        if (isSending || cooldownSeconds > 0 || !recoveryEmailStatus.isValid) return
        feedbackMessage = null
        isSuccess = false
        isSending = true
        scope.launch {
            when (val result = sendSecurePasswordResetEmail(emailInput)) {
                is PasswordResetResult.Sent -> {
                    isSuccess = true
                    feedbackMessage = result.message
                    cooldownSeconds = 60
                }
                is PasswordResetResult.Error -> {
                    isSuccess = false
                    feedbackMessage = result.message
                }
            }
            isSending = false
        }
    }

    AlertDialog(
        onDismissRequest = { if (!isSending) onDismiss() },
        modifier = Modifier.testTag("forgot_password_dialog"),
        icon = {
            Icon(
                imageVector = Icons.Rounded.LockReset,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(28.dp),
            )
        },
        title = {
            Text(
                text = stringResource(R.string.auth_forgot_password_title),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = stringResource(R.string.auth_forgot_password_desc),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                OutlinedTextField(
                    value = emailInput,
                    onValueChange = {
                        emailInput = it
                        if (!isSuccess) feedbackMessage = null
                    },
                    label = { Text(stringResource(R.string.auth_registered_email_label)) },
                    placeholder = { Text(stringResource(R.string.auth_registered_email_placeholder)) },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.AlternateEmail,
                            contentDescription = null,
                        )
                    },
                    trailingIcon = {
                        when {
                            recoveryEmailStatus.isInvalid -> {
                                Icon(
                                    imageVector = Icons.Rounded.ErrorOutline,
                                    contentDescription = stringResource(R.string.auth_email_invalid_cd),
                                    tint = MaterialTheme.colorScheme.error,
                                )
                            }
                            recoveryEmailStatus.isValid -> {
                                Icon(
                                    imageVector = Icons.Rounded.CheckCircle,
                                    contentDescription = stringResource(R.string.auth_email_valid_cd),
                                    tint = extendedColors.success,
                                )
                            }
                        }
                    },
                    isError = recoveryEmailStatus.isInvalid,
                    supportingText = if (recoveryEmailErrorText != null) {
                        {
                            Text(
                                text = recoveryEmailErrorText,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.testTag("forgot_password_email_error"),
                            )
                        }
                    } else {
                        null
                    },
                    singleLine = true,
                    enabled = !isSending,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Email,
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        imeAction = ImeAction.Send,
                    ),
                    keyboardActions = KeyboardActions(
                        onSend = { submitPasswordReset() },
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("forgot_password_email_input"),
                )

                if (feedbackMessage != null) {
                    val containerColor = if (isSuccess) {
                        MaterialTheme.colorScheme.secondaryContainer
                    } else {
                        MaterialTheme.colorScheme.errorContainer
                    }
                    val contentColor = if (isSuccess) {
                        MaterialTheme.colorScheme.onSecondaryContainer
                    } else {
                        MaterialTheme.colorScheme.onErrorContainer
                    }
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = containerColor,
                        contentColor = contentColor,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("forgot_password_feedback_banner"),
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Icon(
                                imageVector = if (isSuccess) {
                                    Icons.Rounded.CheckCircle
                                } else {
                                    Icons.Rounded.ErrorOutline
                                },
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = feedbackMessage.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }

                Text(
                    text = stringResource(R.string.auth_forgot_password_google_note),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { submitPasswordReset() },
                enabled = !isSending && cooldownSeconds == 0 && recoveryEmailStatus.isValid,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("forgot_password_submit_button"),
            ) {
                if (isSending) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        color = MaterialTheme.colorScheme.onPrimary,
                        strokeWidth = 2.dp,
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(stringResource(R.string.auth_forgot_password_sending))
                } else if (cooldownSeconds > 0) {
                    Text(stringResource(R.string.auth_forgot_password_resend_wait, cooldownSeconds))
                } else {
                    Text(stringResource(R.string.auth_forgot_password_send))
                }
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                enabled = !isSending,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("forgot_password_cancel_button"),
            ) {
                Text(stringResource(R.string.auth_forgot_password_close))
            }
        },
    )
}

@Composable
private fun AuthModeTabButton(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = if (selected) {
            MaterialTheme.colorScheme.surface
        } else {
            MaterialTheme.colorScheme.surface.copy(alpha = 0f)
        },
        shadowElevation = if (selected) 2.dp else 0.dp,
        modifier = modifier.heightIn(min = 48.dp),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (selected) {
                    MaterialTheme.colorScheme.primary
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
                modifier = Modifier.size(16.dp),
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = if (selected) {
                    MaterialTheme.colorScheme.primary
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                },
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun FeatureHighlightRow(
    icon: ImageVector,
    text: String,
) {
    Row(
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.secondary,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = text,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun emailValidationErrorText(status: EmailValidationStatus): String? = when (status) {
    EmailValidationStatus.CONTAINS_SPACES -> stringResource(R.string.auth_email_error_spaces)
    EmailValidationStatus.MISSING_AT -> stringResource(R.string.auth_email_error_missing_at)
    EmailValidationStatus.INVALID_DOMAIN -> stringResource(R.string.auth_email_error_invalid_domain)
    EmailValidationStatus.INVALID_FORMAT -> stringResource(R.string.auth_registered_email_invalid)
    EmailValidationStatus.EMPTY, EmailValidationStatus.VALID -> null
}

private fun emailValidationErrorString(
    context: Context,
    status: EmailValidationStatus,
): String = when (status) {
    EmailValidationStatus.CONTAINS_SPACES -> context.getString(R.string.auth_email_error_spaces)
    EmailValidationStatus.MISSING_AT -> context.getString(R.string.auth_email_error_missing_at)
    EmailValidationStatus.INVALID_DOMAIN -> context.getString(R.string.auth_email_error_invalid_domain)
    EmailValidationStatus.INVALID_FORMAT -> context.getString(R.string.auth_registered_email_invalid)
    EmailValidationStatus.EMPTY -> context.getString(R.string.auth_login_email_required)
    EmailValidationStatus.VALID -> ""
}
