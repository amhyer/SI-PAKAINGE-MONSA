package id.makassar.monsalapor.firebase

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ConnectivityStatusResolverTest {

    @Test
    fun `returns OFFLINE_MODE when device network is offline`() {
        val state = resolveHeaderConnectivityState(
            isNetworkOnline = false,
            syncSnapshot = FirestoreSyncSnapshot(
                isFromCache = true,
                hasPendingWrites = true,
                pendingWritesCount = 2,
                hasLoadedSnapshot = true,
            ),
        )

        assertEquals(ConnectivityMode.OFFLINE_MODE, state.mode)
        assertTrue(state.isOffline)
        assertEquals(2, state.pendingWritesCount)
    }

    @Test
    fun `returns SYNCING when device is online and Firestore has pending offline writes`() {
        val state = resolveHeaderConnectivityState(
            isNetworkOnline = true,
            syncSnapshot = FirestoreSyncSnapshot(
                isFromCache = true,
                hasPendingWrites = true,
                pendingWritesCount = 3,
                hasLoadedSnapshot = true,
            ),
        )

        assertEquals(ConnectivityMode.SYNCING, state.mode)
        assertTrue(state.isSyncing)
        assertEquals(3, state.pendingWritesCount)
    }

    @Test
    fun `returns OFFLINE_MODE when Firestore serves from local cache without server connection`() {
        val state = resolveHeaderConnectivityState(
            isNetworkOnline = true,
            syncSnapshot = FirestoreSyncSnapshot(
                isFromCache = true,
                hasPendingWrites = false,
                pendingWritesCount = 0,
                hasLoadedSnapshot = true,
            ),
        )

        assertEquals(ConnectivityMode.OFFLINE_MODE, state.mode)
        assertTrue(state.isFirestoreFromCache)
    }

    @Test
    fun `returns ONLINE_SYNCED when online and synced with Cloud Firestore`() {
        val state = resolveHeaderConnectivityState(
            isNetworkOnline = true,
            syncSnapshot = FirestoreSyncSnapshot(
                isFromCache = false,
                hasPendingWrites = false,
                pendingWritesCount = 0,
                hasLoadedSnapshot = true,
            ),
        )

        assertEquals(ConnectivityMode.ONLINE_SYNCED, state.mode)
        assertFalse(state.isOffline)
        assertFalse(state.isSyncing)
        assertEquals(0, state.pendingWritesCount)
    }
}
