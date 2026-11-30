package id.makassar.monsalapor.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccessibilityNew
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.SchoolRole
import id.makassar.monsalapor.firebase.ConnectivityObserver
import id.makassar.monsalapor.firebase.onGoogleSignInClicked
import id.makassar.monsalapor.firebase.resolveHeaderConnectivityState
import id.makassar.monsalapor.ui.auth.AdminSessionTimeoutGuard
import id.makassar.monsalapor.ui.auth.SchoolAccountSession
import id.makassar.monsalapor.ui.help.HelpGuideScreen
import id.makassar.monsalapor.ui.maps.BerandaWithSchoolMapLayout
import id.makassar.monsalapor.ui.maps.SchoolMapsScreen
import id.makassar.monsalapor.ui.maps.SchoolMapsViewModel
import id.makassar.monsalapor.web.NativeWebUserSession

/**
 * Authenticated shell for direct school-account sessions (such as default Admin `admin`
 * or school backend credentials). Opens immediately on the School Portal Dashboard without
 * forcing a Google Account picker, while keeping Cloud Firestore and Gemini Cloud features
 * strictly gated behind Google Sign-In via Credential Manager.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SchoolAccountMonsaShell(
    session: SchoolAccountSession,
    initialQuery: String?,
    lastUserInteractionElapsedMs: Long,
    onRecordUserActivity: () -> Unit,
    a11yState: AccessibilityUiState,
    onOpenA11yPanel: () -> Unit,
    onCloseA11yPanel: () -> Unit,
    onSetLargeText: (Boolean) -> Unit,
    onSetHighContrast: (Boolean) -> Unit,
    onEnableAllA11y: () -> Unit,
    onResetA11y: () -> Unit,
    onSyncA11yFromWeb: (Boolean, Boolean) -> Unit,
    onSignOut: () -> Unit,
    onAdminSessionTimedOut: () -> Unit,
    onLinkedGoogleAccount: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var selectedTab by rememberSaveable { mutableStateOf(MonsaTab.PORTAL) }
    var showHelpGuide by rememberSaveable { mutableStateOf(false) }
    var showConnectivityDialog by rememberSaveable { mutableStateOf(false) }
    var isLinkingGoogle by remember { mutableStateOf(false) }
    var googleLinkError by remember { mutableStateOf<String?>(null) }

    val isNetworkOnline by remember(context) {
        ConnectivityObserver.observeIsOnline(context)
    }.collectAsStateWithLifecycle(initialValue = ConnectivityObserver.isCurrentlyOnline(context))
    val connectivityState = remember(isNetworkOnline) {
        resolveHeaderConnectivityState(isNetworkOnline = isNetworkOnline)
    }

    val mapsViewModel: SchoolMapsViewModel = viewModel(
        key = "maps_school_${session.uid}",
    )

    val nativeUserSession = remember(session) {
        NativeWebUserSession(
            uid = session.uid,
            displayName = session.displayName,
            email = session.username,
            photoUrl = null,
            roleCode = session.role.code,
            roleLabel = session.role.displayLabel,
            authProvider = "android_school_account",
            apiToken = session.authToken,
        )
    }

    fun triggerGoogleAccountLink() {
        googleLinkError = null
        isLinkingGoogle = true
        onGoogleSignInClicked(
            context = context,
            credentialManager = credentialManager,
            onAuthSuccess = {
                isLinkingGoogle = false
                onLinkedGoogleAccount()
            },
            onAuthError = { msg ->
                isLinkingGoogle = false
                googleLinkError = msg
            },
            scope = scope,
            onAuthCancelled = {
                isLinkingGoogle = false
            },
            preferAuthorizedAccounts = false,
            expectedEmail = null,
        )
    }

    BackHandler(
        enabled = selectedTab != MonsaTab.PORTAL && !a11yState.isPanelOpen && !showHelpGuide,
    ) {
        selectedTab = MonsaTab.PORTAL
    }

    if (showHelpGuide) {
        HelpGuideScreen(
            userRole = session.role,
            onNavigateBack = { showHelpGuide = false },
        )
        AdminSessionTimeoutGuard(
            enabled = session.role == SchoolRole.ADMIN_SEKOLAH,
            lastInteractionElapsedMs = lastUserInteractionElapsedMs,
            onExtendSession = onRecordUserActivity,
            onSessionExpired = {
                showHelpGuide = false
                onAdminSessionTimedOut()
            },
        )
        return
    }

    val portalLabelRes = if (session.role.isStaff) R.string.nav_dashboard else R.string.nav_portal
    val portalIcon = if (session.role.isStaff) Icons.Rounded.Dashboard else MonsaTab.PORTAL.icon

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useNavigationRail = maxWidth >= 600.dp

        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            topBar = {
                Column {
                    TopAppBar(
                        colors = TopAppBarDefaults.topAppBarColors(
                            containerColor = MaterialTheme.colorScheme.primary,
                            titleContentColor = MaterialTheme.colorScheme.onPrimary,
                            actionIconContentColor = MaterialTheme.colorScheme.onPrimary,
                        ),
                        title = {
                            Column {
                                Text(
                                    text = stringResource(R.string.app_name),
                                    style = MaterialTheme.typography.titleMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = MaterialTheme.colorScheme.secondary,
                                        contentColor = MaterialTheme.colorScheme.onSecondary,
                                        modifier = Modifier.testTag("topbar_role_badge"),
                                    ) {
                                        Text(
                                            text = session.role.shortBadge,
                                            style = MaterialTheme.typography.labelSmall,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp),
                                        )
                                    }
                                    Text(
                                        text = session.displayName,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.85f),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        },
                        actions = {
                            HeaderConnectivityChip(
                                state = connectivityState,
                                onClick = { showConnectivityDialog = true },
                            )
                            IconButton(
                            onClick = { showHelpGuide = true },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("help_guide_button"),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.HelpOutline,
                                contentDescription = stringResource(R.string.help_guide_cd),
                            )
                        }
                        IconButton(
                            onClick = onOpenA11yPanel,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("accessibility_settings_fab"),
                        ) {
                            BadgedBox(
                                badge = {
                                    if (a11yState.activeCount > 0) {
                                        Badge(
                                            containerColor = MaterialTheme.colorScheme.secondary,
                                            contentColor = MaterialTheme.colorScheme.onSecondary,
                                        ) {
                                            Text(text = a11yState.activeCount.toString())
                                        }
                                    }
                                },
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.AccessibilityNew,
                                    contentDescription = stringResource(R.string.a11y_fab_cd),
                                )
                            }
                        }
                        IconButton(
                            onClick = onSignOut,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("sign_out_button"),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.Logout,
                                contentDescription = stringResource(R.string.auth_sign_out_cd),
                            )
                        }
                        },
                    )
                    OfflineModeHeaderStrip(
                        state = connectivityState,
                        onClickDetails = { showConnectivityDialog = true },
                    )
                }
            },
            bottomBar = {
                if (!useNavigationRail) {
                    NavigationBar(
                        containerColor = MaterialTheme.colorScheme.surface,
                    ) {
                        MonsaTab.entries.forEach { tab ->
                            val labelRes = if (tab == MonsaTab.PORTAL) portalLabelRes else tab.labelRes
                            val icon = if (tab == MonsaTab.PORTAL) portalIcon else tab.icon
                            NavigationBarItem(
                                selected = selectedTab == tab,
                                onClick = { selectedTab = tab },
                                icon = {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = stringResource(labelRes),
                                    )
                                },
                                label = {
                                    Text(
                                        text = stringResource(labelRes),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                },
                                modifier = Modifier.testTag(tab.testTag),
                            )
                        }
                    }
                }
            },
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                if (useNavigationRail) {
                    NavigationRail(
                        containerColor = MaterialTheme.colorScheme.surface,
                        modifier = Modifier.fillMaxHeight(),
                    ) {
                        MonsaTab.entries.forEach { tab ->
                            val labelRes = if (tab == MonsaTab.PORTAL) portalLabelRes else tab.labelRes
                            val icon = if (tab == MonsaTab.PORTAL) portalIcon else tab.icon
                            NavigationRailItem(
                                selected = selectedTab == tab,
                                onClick = { selectedTab = tab },
                                icon = {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = stringResource(labelRes),
                                    )
                                },
                                label = {
                                    Text(
                                        text = stringResource(labelRes),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                },
                                modifier = Modifier.testTag(tab.testTag),
                            )
                        }
                    }
                    VerticalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f))
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxSize(),
                ) {
                    when (selectedTab) {
                        MonsaTab.PORTAL -> BerandaWithSchoolMapLayout(
                            onOpenFullMaps = { selectedTab = MonsaTab.MAPS },
                        ) {
                            MonsaWebScreen(
                                initialQuery = initialQuery,
                                a11yState = a11yState,
                                onOpenA11yPanel = onOpenA11yPanel,
                                onCloseA11yPanel = onCloseA11yPanel,
                                onSetLargeText = onSetLargeText,
                                onSetHighContrast = onSetHighContrast,
                                onEnableAllA11y = onEnableAllA11y,
                                onResetA11y = onResetA11y,
                                onSyncA11yFromWeb = onSyncA11yFromWeb,
                                embeddedInShell = true,
                                nativeUserSession = nativeUserSession,
                                onRequestNativeSignOut = onSignOut,
                            )
                        }

                        MonsaTab.CLOUD_COMPLAINTS -> CloudGoogleLinkPrompt(
                            icon = Icons.Rounded.CloudDone,
                            session = session,
                            isLinking = isLinkingGoogle,
                            errorMessage = googleLinkError,
                            onLinkGoogle = ::triggerGoogleAccountLink,
                            onBackToDashboard = { selectedTab = MonsaTab.PORTAL },
                        )

                        MonsaTab.GEMINI_AI -> CloudGoogleLinkPrompt(
                            icon = Icons.Rounded.AutoAwesome,
                            session = session,
                            isLinking = isLinkingGoogle,
                            errorMessage = googleLinkError,
                            onLinkGoogle = ::triggerGoogleAccountLink,
                            onBackToDashboard = { selectedTab = MonsaTab.PORTAL },
                        )

                        MonsaTab.MAPS -> SchoolMapsScreen(
                            viewModel = mapsViewModel,
                        )
                    }
                }
            }
        }
    }

    if (showConnectivityDialog) {
        ConnectivityStatusDialog(
            state = connectivityState,
            hasFirestoreSession = false,
            onVerifySync = null,
            onDismiss = { showConnectivityDialog = false },
        )
    }

    AdminSessionTimeoutGuard(
        enabled = session.role == SchoolRole.ADMIN_SEKOLAH,
        lastInteractionElapsedMs = lastUserInteractionElapsedMs,
        onExtendSession = onRecordUserActivity,
        onSessionExpired = onAdminSessionTimedOut,
    )
}

@Composable
private fun CloudGoogleLinkPrompt(
    icon: ImageVector,
    session: SchoolAccountSession,
    isLinking: Boolean,
    errorMessage: String?,
    onLinkGoogle: () -> Unit,
    onBackToDashboard: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 2.dp,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 500.dp),
        ) {
            Column(
                modifier = Modifier.padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(56.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            modifier = Modifier.size(30.dp),
                        )
                    }
                }

                Text(
                    text = stringResource(R.string.cloud_google_link_title),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    color = MaterialTheme.colorScheme.onSurface,
                )

                Text(
                    text = stringResource(
                        R.string.cloud_google_link_desc,
                        session.displayName,
                        session.role.displayLabel,
                    ),
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                if (!errorMessage.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ErrorOutline,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(4.dp))

                Button(
                    onClick = onLinkGoogle,
                    enabled = !isLinking,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                        .testTag("cloud_link_google_button"),
                ) {
                    if (isLinking) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            color = MaterialTheme.colorScheme.onPrimary,
                            strokeWidth = 2.dp,
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(text = stringResource(R.string.auth_signing_in))
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.CloudDone,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.cloud_google_link_button),
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }

                OutlinedButton(
                    onClick = onBackToDashboard,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .testTag("cloud_back_to_dashboard_button"),
                ) {
                    Text(text = stringResource(R.string.cloud_google_link_back_dashboard))
                }
            }
        }
    }
}
