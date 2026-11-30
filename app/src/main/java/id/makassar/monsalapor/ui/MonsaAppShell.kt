package id.makassar.monsalapor.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccessibilityNew
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.ManageAccounts
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import id.makassar.monsalapor.R
import id.makassar.monsalapor.data.MonsaFirestoreRepository
import id.makassar.monsalapor.data.SchoolRole
import id.makassar.monsalapor.firebase.ConnectivityObserver
import id.makassar.monsalapor.firebase.FcmRegistrationState
import id.makassar.monsalapor.firebase.MonsaFcmManager
import id.makassar.monsalapor.firebase.MonsaNotificationChannels
import id.makassar.monsalapor.firebase.authStateFlow
import id.makassar.monsalapor.firebase.resolveHeaderConnectivityState
import id.makassar.monsalapor.firebase.signOutWithCleanup
import id.makassar.monsalapor.ui.ai.GeminiAssistantViewModel
import id.makassar.monsalapor.ui.ai.GeminiHubScreen
import id.makassar.monsalapor.ui.auth.AdminSessionTimeoutGuard
import id.makassar.monsalapor.ui.auth.AuthScreen
import id.makassar.monsalapor.ui.auth.SchoolAccountSession
import id.makassar.monsalapor.ui.complaints.CloudComplaintsScreen
import id.makassar.monsalapor.ui.complaints.CloudComplaintsViewModel
import id.makassar.monsalapor.ui.help.HelpGuideScreen
import id.makassar.monsalapor.ui.maps.BerandaWithSchoolMapLayout
import id.makassar.monsalapor.ui.maps.SchoolMapsScreen
import id.makassar.monsalapor.ui.maps.SchoolMapsViewModel
import id.makassar.monsalapor.ui.notifications.ComplaintStatusNotifierViewModel
import id.makassar.monsalapor.ui.notifications.NotificationCenterSheet
import id.makassar.monsalapor.ui.notifications.StatusChangeBanner
import id.makassar.monsalapor.ui.staff.StaffRoleManagementSheet
import id.makassar.monsalapor.ui.staff.StaffRoleManagementViewModel
import id.makassar.monsalapor.web.NativeWebUserSession
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal enum class MonsaTab(
    val labelRes: Int,
    val icon: ImageVector,
    val testTag: String,
) {
    PORTAL(R.string.nav_portal, Icons.Rounded.Public, "nav_tab_portal"),
    CLOUD_COMPLAINTS(R.string.nav_cloud_complaints, Icons.Rounded.CloudDone, "nav_tab_cloud"),
    GEMINI_AI(R.string.nav_gemini_ai, Icons.Rounded.AutoAwesome, "nav_tab_ai"),
    MAPS(R.string.nav_maps, Icons.Rounded.Map, "nav_tab_maps"),
}

@Composable
fun MonsaAppShell(
    initialQuery: String?,
    a11yState: AccessibilityUiState,
    onOpenA11yPanel: () -> Unit,
    onCloseA11yPanel: () -> Unit,
    onSetLargeText: (Boolean) -> Unit,
    onSetHighContrast: (Boolean) -> Unit,
    onEnableAllA11y: () -> Unit,
    onResetA11y: () -> Unit,
    onSyncA11yFromWeb: (Boolean, Boolean) -> Unit,
    openComplaintsTabToken: Int = 0,
    lastUserInteractionElapsedMs: Long = android.os.SystemClock.elapsedRealtime(),
    onRecordUserActivity: () -> Unit = {},
) {
    val context = LocalContext.current
    val authFlow = remember(context) {
        if (com.google.firebase.FirebaseApp.getApps(context).isEmpty()) {
            com.google.firebase.FirebaseApp.initializeApp(context)
        }
        runCatching { Firebase.auth.authStateFlow() }
            .getOrElse { kotlinx.coroutines.flow.flowOf(null) }
    }
    val initialUser = remember(context) {
        runCatching { Firebase.auth.currentUser }.getOrNull()
    }
    val authUser by authFlow.collectAsStateWithLifecycle(initialValue = initialUser)
    var schoolSession by rememberSaveable(stateSaver = SchoolAccountSession.Saver) {
        mutableStateOf<SchoolAccountSession?>(null)
    }
    var pendingRegDisplayName by rememberSaveable { mutableStateOf<String?>(null) }
    var pendingRegRoleLabel by rememberSaveable { mutableStateOf<String?>(null) }
    var sessionTimeoutNotice by rememberSaveable { mutableStateOf<String?>(null) }

    LaunchedEffect(authUser) {
        if (authUser != null && schoolSession != null) {
            schoolSession = null
        }
    }

    val user = authUser
    val activeSchoolSession = schoolSession
    when {
        user != null -> {
            key(user.uid) {
                AuthenticatedMonsaShell(
                    user = user,
                    initialQuery = initialQuery,
                    openComplaintsTabToken = openComplaintsTabToken,
                    lastUserInteractionElapsedMs = lastUserInteractionElapsedMs,
                    onRecordUserActivity = onRecordUserActivity,
                    a11yState = a11yState,
                    pendingRegDisplayName = pendingRegDisplayName,
                    pendingRegRoleLabel = pendingRegRoleLabel,
                    onConsumedRegistrationProfile = {
                        pendingRegDisplayName = null
                        pendingRegRoleLabel = null
                    },
                    onAdminSessionTimedOut = {
                        sessionTimeoutNotice = context.getString(R.string.admin_timeout_expired_banner)
                    },
                    onOpenA11yPanel = onOpenA11yPanel,
                    onCloseA11yPanel = onCloseA11yPanel,
                    onSetLargeText = onSetLargeText,
                    onSetHighContrast = onSetHighContrast,
                    onEnableAllA11y = onEnableAllA11y,
                    onResetA11y = onResetA11y,
                    onSyncA11yFromWeb = onSyncA11yFromWeb,
                )
            }
        }

        activeSchoolSession != null -> {
            key("school_${activeSchoolSession.uid}_${activeSchoolSession.username}") {
                SchoolAccountMonsaShell(
                    session = activeSchoolSession,
                    initialQuery = initialQuery,
                    lastUserInteractionElapsedMs = lastUserInteractionElapsedMs,
                    onRecordUserActivity = onRecordUserActivity,
                    a11yState = a11yState,
                    onOpenA11yPanel = onOpenA11yPanel,
                    onCloseA11yPanel = onCloseA11yPanel,
                    onSetLargeText = onSetLargeText,
                    onSetHighContrast = onSetHighContrast,
                    onEnableAllA11y = onEnableAllA11y,
                    onResetA11y = onResetA11y,
                    onSyncA11yFromWeb = onSyncA11yFromWeb,
                    onSignOut = {
                        sessionTimeoutNotice = null
                        schoolSession = null
                    },
                    onAdminSessionTimedOut = {
                        sessionTimeoutNotice = context.getString(R.string.admin_timeout_expired_banner)
                        schoolSession = null
                    },
                    onLinkedGoogleAccount = {
                        sessionTimeoutNotice = null
                        schoolSession = null
                    },
                )
            }
        }

        else -> {
            AuthScreen(
                a11yState = a11yState,
                onOpenA11yPanel = onOpenA11yPanel,
                sessionTimeoutNotice = sessionTimeoutNotice,
                onDismissSessionTimeoutNotice = { sessionTimeoutNotice = null },
                onAuthSuccess = { displayName, roleLabel ->
                    sessionTimeoutNotice = null
                    pendingRegDisplayName = displayName
                    pendingRegRoleLabel = roleLabel
                    onRecordUserActivity()
                },
                onSchoolAccountLoginSuccess = { session ->
                    sessionTimeoutNotice = null
                    schoolSession = session
                    onRecordUserActivity()
                },
            )
        }
    }

    if (a11yState.isPanelOpen) {
        AccessibilitySettingsSheet(
            state = a11yState,
            onToggleLargeText = onSetLargeText,
            onToggleHighContrast = onSetHighContrast,
            onEnableAll = onEnableAllA11y,
            onResetDefaults = onResetA11y,
            onDismiss = onCloseA11yPanel,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AuthenticatedMonsaShell(
    user: FirebaseUser,
    initialQuery: String?,
    openComplaintsTabToken: Int,
    lastUserInteractionElapsedMs: Long,
    onRecordUserActivity: () -> Unit,
    a11yState: AccessibilityUiState,
    pendingRegDisplayName: String?,
    pendingRegRoleLabel: String?,
    onConsumedRegistrationProfile: () -> Unit,
    onAdminSessionTimedOut: () -> Unit,
    onOpenA11yPanel: () -> Unit,
    onCloseA11yPanel: () -> Unit,
    onSetLargeText: (Boolean) -> Unit,
    onSetHighContrast: (Boolean) -> Unit,
    onEnableAllA11y: () -> Unit,
    onResetA11y: () -> Unit,
    onSyncA11yFromWeb: (Boolean, Boolean) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    var selectedTab by rememberSaveable { mutableStateOf(MonsaTab.PORTAL) }
    var showNotificationsSheet by rememberSaveable { mutableStateOf(false) }
    var showStaffRoleSheet by rememberSaveable { mutableStateOf(false) }
    var showHelpGuide by rememberSaveable { mutableStateOf(false) }
    var showConnectivityDialog by rememberSaveable { mutableStateOf(false) }
    var jumpToHistoryToken by rememberSaveable { mutableIntStateOf(0) }

    LaunchedEffect(user.uid, pendingRegDisplayName, pendingRegRoleLabel) {
        val repository = MonsaFirestoreRepository(context)
        repository.ensureUserProfile(
            user = user,
            preferredDisplayName = pendingRegDisplayName,
            preferredRoleLabel = pendingRegRoleLabel,
        )
        if (pendingRegDisplayName != null || pendingRegRoleLabel != null) {
            onConsumedRegistrationProfile()
        }
    }

    val complaintsViewModel: CloudComplaintsViewModel = viewModel(
        key = "complaints_${user.uid}",
        factory = CloudComplaintsViewModel.factory(context, user.uid),
    )
    val notifierViewModel: ComplaintStatusNotifierViewModel = viewModel(
        key = "notifier_${user.uid}",
        factory = ComplaintStatusNotifierViewModel.factory(context, user.uid),
    )
    val geminiViewModel: GeminiAssistantViewModel = viewModel(
        key = "gemini_${user.uid}",
        factory = GeminiAssistantViewModel.factory(context, user.uid),
    )
    val mapsViewModel: SchoolMapsViewModel = viewModel(
        key = "maps_${user.uid}",
    )

    val userRole by complaintsViewModel.userRole.collectAsStateWithLifecycle()
    val firestoreSyncSnapshot by complaintsViewModel.firestoreSyncSnapshot.collectAsStateWithLifecycle()
    val isNetworkOnline by remember(context) {
        ConnectivityObserver.observeIsOnline(context)
    }.collectAsStateWithLifecycle(initialValue = ConnectivityObserver.isCurrentlyOnline(context))
    val connectivityState = remember(isNetworkOnline, firestoreSyncSnapshot) {
        resolveHeaderConnectivityState(
            isNetworkOnline = isNetworkOnline,
            syncSnapshot = firestoreSyncSnapshot,
        )
    }
    val notificationsState by notifierViewModel.notificationsState.collectAsStateWithLifecycle()
    val unreadCount by notifierViewModel.unreadCount.collectAsStateWithLifecycle()
    val activeBanner by notifierViewModel.activeBanner.collectAsStateWithLifecycle()

    var hasNotifPermission by remember {
        mutableStateOf(MonsaNotificationChannels.hasNotificationPermission(context))
    }
    var promptedNotifPermission by rememberSaveable(user.uid) { mutableStateOf(false) }
    var fcmState by remember { mutableStateOf(FcmRegistrationState()) }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasNotifPermission = granted
    }

    LaunchedEffect(openComplaintsTabToken) {
        if (openComplaintsTabToken > 0) {
            selectedTab = MonsaTab.CLOUD_COMPLAINTS
            jumpToHistoryToken += 1
        }
    }

    // Request Android 13+ POST_NOTIFICATIONS runtime permission for verified Guru/Kepala Sekolah
    LaunchedEffect(userRole, hasNotifPermission, promptedNotifPermission) {
        if (userRole.isStaff &&
            !hasNotifPermission &&
            !promptedNotifPermission &&
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
        ) {
            promptedNotifPermission = true
            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    // Register/unsubscribe FCM topics & persist staff device token in Cloud Firestore
    LaunchedEffect(user.uid, userRole, hasNotifPermission) {
        if (userRole.isStaff) {
            fcmState = fcmState.copy(isSyncing = true)
        }
        fcmState = MonsaFcmManager.syncStaffRegistration(
            context = context,
            user = user,
            role = userRole,
        )
    }

    val nativeUserSession = remember(
        user.uid,
        user.displayName,
        user.email,
        user.photoUrl,
        userRole,
    ) {
        NativeWebUserSession(
            uid = user.uid,
            displayName = user.displayName?.takeIf { it.isNotBlank() }
                ?: user.email?.substringBefore('@')?.takeIf { it.isNotBlank() }
                ?: "Pengguna MONSA",
            email = user.email.orEmpty(),
            photoUrl = user.photoUrl?.toString(),
            roleCode = userRole.code,
            roleLabel = userRole.displayLabel,
        )
    }

    fun performSignOut() {
        geminiViewModel.stopVoiceConversation()
        scope.launch {
            withContext(NonCancellable) {
                MonsaFcmManager.clearStaffRegistrationOnSignOut(
                    context = context,
                    uid = user.uid,
                )
            }
            signOutWithCleanup(
                credentialManager = credentialManager,
                scope = scope,
            )
        }
    }

    fun navigateToComplaintHistory() {
        selectedTab = MonsaTab.CLOUD_COMPLAINTS
        jumpToHistoryToken += 1
    }

    BackHandler(
        enabled = selectedTab != MonsaTab.PORTAL &&
            !a11yState.isPanelOpen &&
            !showNotificationsSheet &&
            !showStaffRoleSheet &&
            !showHelpGuide,
    ) {
        selectedTab = MonsaTab.PORTAL
    }

    if (showHelpGuide) {
        HelpGuideScreen(
            userRole = userRole,
            onNavigateBack = { showHelpGuide = false },
        )
        AdminSessionTimeoutGuard(
            enabled = userRole == SchoolRole.ADMIN_SEKOLAH,
            lastInteractionElapsedMs = lastUserInteractionElapsedMs,
            onExtendSession = onRecordUserActivity,
            onSessionExpired = {
                showHelpGuide = false
                onAdminSessionTimedOut()
                performSignOut()
            },
        )
        return
    }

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
                                val accountLabel = user.displayName?.takeIf { it.isNotBlank() }
                                    ?: user.email?.takeIf { it.isNotBlank() }
                                    ?: stringResource(R.string.school_subtitle)
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    if (userRole.isStaff) {
                                        Surface(
                                            shape = RoundedCornerShape(999.dp),
                                            color = MaterialTheme.colorScheme.secondary,
                                            contentColor = MaterialTheme.colorScheme.onSecondary,
                                            modifier = Modifier.testTag("topbar_role_badge"),
                                        ) {
                                            Text(
                                                text = userRole.shortBadge,
                                                style = MaterialTheme.typography.labelSmall,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 1.dp),
                                            )
                                        }
                                    }
                                    Text(
                                        text = accountLabel,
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
                            if (userRole.canManageStaff) {
                                IconButton(
                                    onClick = { showStaffRoleSheet = true },
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .testTag("manage_staff_roles_button"),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.ManageAccounts,
                                        contentDescription = stringResource(R.string.staff_manage_cd),
                                    )
                                }
                            }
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
                            onClick = { showNotificationsSheet = true },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("notifications_bell_button"),
                        ) {
                            BadgedBox(
                                badge = {
                                    if (unreadCount > 0) {
                                        Badge(
                                            containerColor = MaterialTheme.colorScheme.error,
                                            contentColor = MaterialTheme.colorScheme.onError,
                                        ) {
                                            Text(
                                                text = if (unreadCount > 9) "9+" else unreadCount.toString(),
                                            )
                                        }
                                    }
                                },
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Notifications,
                                    contentDescription = stringResource(R.string.notif_bell_cd),
                                )
                            }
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
                            onClick = ::performSignOut,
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
                            NavigationBarItem(
                                selected = selectedTab == tab,
                                onClick = { selectedTab = tab },
                                icon = {
                                    Icon(
                                        imageVector = tab.icon,
                                        contentDescription = stringResource(tab.labelRes),
                                    )
                                },
                                label = {
                                    Text(
                                        text = stringResource(tab.labelRes),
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
                            NavigationRailItem(
                                selected = selectedTab == tab,
                                onClick = { selectedTab = tab },
                                icon = {
                                    Icon(
                                        imageVector = tab.icon,
                                        contentDescription = stringResource(tab.labelRes),
                                    )
                                },
                                label = {
                                    Text(
                                        text = stringResource(tab.labelRes),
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
                                onRequestNativeSignOut = ::performSignOut,
                            )
                        }
                        MonsaTab.CLOUD_COMPLAINTS -> CloudComplaintsScreen(
                            viewModel = complaintsViewModel,
                            jumpToHistoryToken = jumpToHistoryToken,
                            onOpenStaffManagement = if (userRole.canManageStaff) {
                                { showStaffRoleSheet = true }
                            } else {
                                null
                            },
                            onOpenHelpGuide = { showHelpGuide = true },
                        )
                        MonsaTab.GEMINI_AI -> GeminiHubScreen(
                            viewModel = geminiViewModel,
                        )
                        MonsaTab.MAPS -> SchoolMapsScreen(
                            viewModel = mapsViewModel,
                        )
                    }

                    // Floating real-time in-app notification banner whenever Firestore status changes
                    androidx.compose.animation.AnimatedVisibility(
                        visible = activeBanner != null,
                        enter = slideInVertically(initialOffsetY = { -it }) + fadeIn(),
                        exit = slideOutVertically(targetOffsetY = { -it }) + fadeOut(),
                        modifier = Modifier.align(Alignment.TopCenter),
                    ) {
                        activeBanner?.let { banner ->
                            StatusChangeBanner(
                                banner = banner,
                                userEmail = user.email,
                                onViewHistory = ::navigateToComplaintHistory,
                                onDismiss = notifierViewModel::dismissBanner,
                            )
                        }
                    }
                }
            }
        }
    }

    if (showNotificationsSheet) {
        NotificationCenterSheet(
            notificationsState = notificationsState,
            unreadCount = unreadCount,
            userEmail = user.email,
            userRole = userRole,
            hasNotificationPermission = hasNotifPermission,
            fcmState = fcmState,
            onRequestNotificationPermission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                { notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
            } else {
                null
            },
            onMarkRead = notifierViewModel::markAsRead,
            onMarkAllRead = notifierViewModel::markAllAsRead,
            onClearAll = notifierViewModel::clearAll,
            onOpenHistory = ::navigateToComplaintHistory,
            onDismiss = { showNotificationsSheet = false },
        )
    }

    if (showStaffRoleSheet && userRole.canManageStaff) {
        val staffRoleViewModel: StaffRoleManagementViewModel = viewModel(
            key = "staff_roles_${user.uid}",
            factory = StaffRoleManagementViewModel.factory(context),
        )
        StaffRoleManagementSheet(
            viewModel = staffRoleViewModel,
            onDismiss = { showStaffRoleSheet = false },
        )
    }

    if (showConnectivityDialog) {
        ConnectivityStatusDialog(
            state = connectivityState,
            hasFirestoreSession = true,
            onVerifySync = complaintsViewModel::verifyPendingWritesSync,
            onDismiss = { showConnectivityDialog = false },
        )
    }

    AdminSessionTimeoutGuard(
        enabled = userRole == SchoolRole.ADMIN_SEKOLAH,
        lastInteractionElapsedMs = lastUserInteractionElapsedMs,
        onExtendSession = onRecordUserActivity,
        onSessionExpired = {
            onAdminSessionTimedOut()
            performSignOut()
        },
    )
}
