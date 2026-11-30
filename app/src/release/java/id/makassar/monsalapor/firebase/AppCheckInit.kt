package id.makassar.monsalapor.firebase

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.recaptcha.RecaptchaAppCheckProviderFactory
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "AppCheckInit"
private const val RECAPTCHA_SITE_KEY_RES = "recaptcha_site_key"
private val isReleaseAppCheckInstalled = AtomicBoolean(false)

/**
 * Production release Firebase App Check initializer.
 * Exclusively uses `RecaptchaAppCheckProviderFactory` without any debug provider dependency
 * or intent-based debug token override.
 */
@SuppressLint("DiscouragedApi")
fun configureAppCheck(context: Context, intent: Intent?) {
    @Suppress("UNUSED_VARIABLE")
    val ignoredIntent = intent
    try {
        val appContext = context.applicationContext
        if (FirebaseApp.getApps(appContext).isEmpty()) {
            FirebaseApp.initializeApp(appContext)
        }

        if (!isReleaseAppCheckInstalled.compareAndSet(false, true)) {
            return
        }

        val resId = appContext.resources.getIdentifier(
            RECAPTCHA_SITE_KEY_RES,
            "string",
            appContext.packageName,
        )
        if (resId != 0) {
            val siteKey = appContext.getString(resId).trim()
            if (siteKey.isNotEmpty()) {
                val appCheck = FirebaseAppCheck.getInstance()
                appCheck.setTokenAutoRefreshEnabled(true)
                appCheck.installAppCheckProviderFactory(
                    RecaptchaAppCheckProviderFactory.getInstance(siteKey),
                )
            } else {
                isReleaseAppCheckInstalled.set(false)
                Log.e(TAG, "recaptcha_site_key resource string is blank.")
            }
        } else {
            isReleaseAppCheckInstalled.set(false)
            Log.e(TAG, "recaptcha_site_key string resource not found in package.")
        }
    } catch (e: Exception) {
        isReleaseAppCheckInstalled.set(false)
        Log.e(TAG, "Failed to initialize Firebase App Check (release)", e)
    }
}
