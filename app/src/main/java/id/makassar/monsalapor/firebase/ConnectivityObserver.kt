package id.makassar.monsalapor.firebase

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged

enum class ConnectivityMode {
    ONLINE_SYNCED,
    SYNCING,
    OFFLINE_MODE,
}

data class FirestoreSyncSnapshot(
    val isFromCache: Boolean = false,
    val hasPendingWrites: Boolean = false,
    val pendingWritesCount: Int = 0,
    val hasLoadedSnapshot: Boolean = false,
)

data class HeaderConnectivityState(
    val mode: ConnectivityMode = ConnectivityMode.ONLINE_SYNCED,
    val isNetworkOnline: Boolean = true,
    val isFirestoreFromCache: Boolean = false,
    val pendingWritesCount: Int = 0,
) {
    val isOffline: Boolean
        get() = mode == ConnectivityMode.OFFLINE_MODE

    val isSyncing: Boolean
        get() = mode == ConnectivityMode.SYNCING
}

/**
 * Pure state resolver combining device network connectivity with Cloud Firestore's
 * real-time SnapshotMetadata (fromCache & hasPendingWrites).
 */
fun resolveHeaderConnectivityState(
    isNetworkOnline: Boolean,
    syncSnapshot: FirestoreSyncSnapshot = FirestoreSyncSnapshot(),
): HeaderConnectivityState {
    val pendingCount = syncSnapshot.pendingWritesCount.coerceAtLeast(
        if (syncSnapshot.hasPendingWrites) 1 else 0,
    )
    val servingOfflineCache = syncSnapshot.hasLoadedSnapshot && syncSnapshot.isFromCache

    val mode = when {
        !isNetworkOnline -> ConnectivityMode.OFFLINE_MODE
        pendingCount > 0 -> ConnectivityMode.SYNCING
        servingOfflineCache -> ConnectivityMode.OFFLINE_MODE
        else -> ConnectivityMode.ONLINE_SYNCED
    }

    return HeaderConnectivityState(
        mode = mode,
        isNetworkOnline = isNetworkOnline,
        isFirestoreFromCache = servingOfflineCache,
        pendingWritesCount = pendingCount,
    )
}

/**
 * Observes real Android network connectivity via ConnectivityManager.NetworkCallback.
 */
object ConnectivityObserver {

    fun isCurrentlyOnline(context: Context): Boolean {
        val cm = context.applicationContext.getSystemService(Context.CONNECTIVITY_SERVICE)
            as? ConnectivityManager ?: return true
        val activeNetwork = cm.activeNetwork ?: return false
        val capabilities = cm.getNetworkCapabilities(activeNetwork) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    fun observeIsOnline(context: Context): Flow<Boolean> = callbackFlow {
        val appContext = context.applicationContext
        val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        if (cm == null) {
            trySend(true)
            close()
            return@callbackFlow
        }

        fun emitCurrent() {
            trySend(isCurrentlyOnline(appContext))
        }

        emitCurrent()

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                emitCurrent()
            }

            override fun onLost(network: Network) {
                emitCurrent()
            }

            override fun onCapabilitiesChanged(
                network: Network,
                networkCapabilities: NetworkCapabilities,
            ) {
                emitCurrent()
            }

            override fun onUnavailable() {
                trySend(false)
            }
        }

        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()

        runCatching { cm.registerNetworkCallback(request, callback) }
            .onFailure { emitCurrent() }

        awaitClose {
            runCatching { cm.unregisterNetworkCallback(callback) }
        }
    }.distinctUntilChanged()
}
