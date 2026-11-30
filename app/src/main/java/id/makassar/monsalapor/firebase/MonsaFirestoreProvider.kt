package id.makassar.monsalapor.firebase

import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.firestoreSettings
import com.google.firebase.firestore.persistentCacheSettings
import id.makassar.monsalapor.R
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Centralized Firestore provider for SI-PAKAINGE MONSA.
 *
 * Ensures the named Cloud Firestore database (`R.string.firestore_database_id`) is
 * configured with disk-backed offline persistence (`persistentCacheSettings`) in the
 * main application entry point before any reads or writes occur, so complaints created
 * offline are cached locally and transmitted automatically when connectivity returns.
 */
object MonsaFirestoreProvider {
    private const val TAG = "MonsaFirestoreProvider"
    private val configured = AtomicBoolean(false)

    val isOfflinePersistenceConfigured: Boolean
        get() = configured.get()

    /**
     * Initializes Firebase (if needed) and enables persistent disk caching with
     * unlimited cache size on the app's named Firestore database.
     * Safe to invoke multiple times; configuration runs once before first use.
     */
    fun initializeOfflinePersistence(context: Context): FirebaseFirestore {
        val appContext = context.applicationContext
        if (FirebaseApp.getApps(appContext).isEmpty()) {
            FirebaseApp.initializeApp(appContext)
        }
        val databaseId = appContext.getString(R.string.firestore_database_id)
        val db = FirebaseFirestore.getInstance(databaseId)
        if (configured.compareAndSet(false, true)) {
            runCatching {
                val settings = firestoreSettings {
                    setLocalCacheSettings(
                        persistentCacheSettings {
                            setSizeBytes(FirebaseFirestoreSettings.CACHE_SIZE_UNLIMITED)
                        },
                    )
                }
                db.firestoreSettings = settings
                Log.i(TAG, "Firestore offline persistence enabled (database=$databaseId)")
            }.onFailure { err ->
                // IllegalStateException can happen if Firestore was already accessed in tests;
                // persistent cache remains active by default on Android.
                Log.w(TAG, "Firestore settings already initialized or skipped: ${err.message}")
            }
        }
        return db
    }

    /**
     * Returns the named Firestore instance with offline persistence ensured.
     */
    fun getDatabase(context: Context): FirebaseFirestore =
        initializeOfflinePersistence(context)
}
