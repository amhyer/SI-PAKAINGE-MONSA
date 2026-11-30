package id.makassar.monsalapor

import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import id.makassar.monsalapor.firebase.MonsaFirestoreProvider
import id.makassar.monsalapor.firebase.MonsaNotificationChannels
import id.makassar.monsalapor.firebase.configureAppCheck
import id.makassar.monsalapor.ui.AccessibilityViewModel
import id.makassar.monsalapor.ui.MonsaAppShell
import id.makassar.monsalapor.ui.theme.SiPakaingeMonsaTheme

class MainActivity : ComponentActivity() {
    private var launchQuery by mutableStateOf<String?>(null)
    private var openComplaintsTabToken by mutableIntStateOf(0)
    private var lastUserInteractionElapsedMs by mutableLongStateOf(SystemClock.elapsedRealtime())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        MonsaFirestoreProvider.initializeOfflinePersistence(applicationContext)
        configureAppCheck(this, intent)
        MonsaNotificationChannels.ensureChannels(this)
        launchQuery = intent?.data?.query
        if (intent?.getStringExtra(MonsaNotificationChannels.EXTRA_OPEN_TAB) ==
            MonsaNotificationChannels.TAB_CLOUD_COMPLAINTS
        ) {
            openComplaintsTabToken += 1
        }
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(NAVY_BAR_COLOR),
            navigationBarStyle = SystemBarStyle.dark(NAVY_BAR_COLOR),
        )
        setContent {
            val a11yViewModel: AccessibilityViewModel = viewModel(
                factory = AccessibilityViewModel.factory(applicationContext),
            )
            val a11yState by a11yViewModel.uiState.collectAsStateWithLifecycle()

            var appliedHighContrast by remember { mutableStateOf(false) }

            LaunchedEffect(a11yState.highContrastEnabled) {
                if (a11yState.highContrastEnabled != appliedHighContrast) {
                    appliedHighContrast = a11yState.highContrastEnabled
                    val barColor = if (a11yState.highContrastEnabled) {
                        HIGH_CONTRAST_BAR_COLOR
                    } else {
                        NAVY_BAR_COLOR
                    }
                    enableEdgeToEdge(
                        statusBarStyle = SystemBarStyle.dark(barColor),
                        navigationBarStyle = SystemBarStyle.dark(barColor),
                    )
                }
            }

            SiPakaingeMonsaTheme(
                highContrast = a11yState.highContrastEnabled,
                largeText = a11yState.largeTextEnabled,
            ) {
                MonsaAppShell(
                    initialQuery = launchQuery,
                    openComplaintsTabToken = openComplaintsTabToken,
                    lastUserInteractionElapsedMs = lastUserInteractionElapsedMs,
                    onRecordUserActivity = {
                        lastUserInteractionElapsedMs = SystemClock.elapsedRealtime()
                    },
                    a11yState = a11yState,
                    onOpenA11yPanel = a11yViewModel::openPanel,
                    onCloseA11yPanel = a11yViewModel::closePanel,
                    onSetLargeText = a11yViewModel::setLargeText,
                    onSetHighContrast = a11yViewModel::setHighContrast,
                    onEnableAllA11y = a11yViewModel::enableAll,
                    onResetA11y = a11yViewModel::resetDefaults,
                    onSyncA11yFromWeb = a11yViewModel::syncFromWeb,
                )
            }
        }
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        lastUserInteractionElapsedMs = SystemClock.elapsedRealtime()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        lastUserInteractionElapsedMs = SystemClock.elapsedRealtime()
        configureAppCheck(this, intent)
        val updatedQuery = intent.data?.query
        if (!updatedQuery.isNullOrBlank()) {
            launchQuery = updatedQuery
        }
        if (intent.getStringExtra(MonsaNotificationChannels.EXTRA_OPEN_TAB) ==
            MonsaNotificationChannels.TAB_CLOUD_COMPLAINTS
        ) {
            openComplaintsTabToken += 1
        }
    }

    companion object {
        private const val NAVY_BAR_COLOR = 0xFF0B2D52.toInt()
        private const val HIGH_CONTRAST_BAR_COLOR = 0xFF000000.toInt()
    }
}
