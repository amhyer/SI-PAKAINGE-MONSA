package id.makassar.monsalapor

import android.app.Application
import id.makassar.monsalapor.firebase.MonsaFirestoreProvider

/**
 * Main Android Application entry point for SI-PAKAINGE MONSA.
 *
 * Configures Cloud Firestore offline persistence at process startup before any
 * Activity, Service, or ViewModel accesses Firestore, guaranteeing user complaints
 * can be cached locally offline and synced automatically once connectivity returns.
 */
class MonsaApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        MonsaFirestoreProvider.initializeOfflinePersistence(this)
    }
}
