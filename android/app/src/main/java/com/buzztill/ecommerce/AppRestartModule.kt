package com.buzztill.ecommerce

import com.facebook.react.ReactApplication
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.uimanager.ViewManager

/**
 * Reloads the app, for a change React Native only applies on a restart: the
 * layout direction after picking a right-to-left language (or leaving one).
 */
class AppRestartModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "AppRestart"

  @ReactMethod
  fun restart() {
    val app = reactApplicationContext.applicationContext as? ReactApplication ?: return
    UiThreadUtil.runOnUiThread { app.reactHost?.reload("Layout direction changed") }
  }
}

class AppRestartPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(AppRestartModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
