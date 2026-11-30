# Keep JavaScript bridge methods exposed to the bundled portal WebView
-keepclassmembers class id.makassar.monsalapor.web.MonsaJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Firestore data models, constructors, and @Keep annotated classes for R8 release builds
-keep @androidx.annotation.Keep class * { *; }
-keep class id.makassar.monsalapor.data.** { *; }
-keepclassmembers class id.makassar.monsalapor.data.** { *; }

# Strip debug and verbose Android Log calls from production release bytecode
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}
