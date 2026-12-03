import UIKit
import React
import React_RCTAppDelegate

/**
 * Hosts the React Native root view in a UIWindowScene.
 *
 * iOS 26 made the scene lifecycle mandatory: an app that still builds its
 * window from the app delegate trips a UIKit runtime issue at launch, which
 * stops on a breakpoint under the debugger and is a hard failure on newer
 * systems. React Native 0.87 ships no scene helper of its own, so the window
 * is created here and handed to the same factory the app delegate builds.
 *
 * It is also where links arrive. Under the scene lifecycle iOS hands Universal
 * Links (table QR codes) and URL-scheme opens to the scene, never to the app
 * delegate, so this class forwards them to React Native's Linking module.
 */
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }

    // The factory is owned by the app delegate so it outlives any one scene
    // and is only ever constructed once.
    guard
      let appDelegate = UIApplication.shared.delegate as? AppDelegate,
      let factory = appDelegate.reactNativeFactory
    else {
      return
    }

    let window = UIWindow(windowScene: windowScene)
    self.window = window

    factory.startReactNative(
      withModuleName: AppDelegate.moduleName,
      in: window,
      launchOptions: Self.launchOptions(appDelegate.launchOptions, adding: connectionOptions)
    )
  }

  /** A Universal Link opened while the app is already running. */
  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    RCTLinkingManager.application(
      UIApplication.shared,
      continue: userActivity,
      restorationHandler: { _ in }
    )
  }

  /** A URL-scheme link opened while the app is already running. */
  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let url = URLContexts.first?.url else { return }
    RCTLinkingManager.application(UIApplication.shared, open: url, options: [:])
  }

  /**
   * A link that cold-starts the app comes in the scene's connection options,
   * not in the app delegate's launch options — yet Linking.getInitialURL()
   * reads only the launch options. Copying the link across is what lets a
   * scanned table code that launches the app reach JavaScript at all.
   */
  private static func launchOptions(
    _ base: [UIApplication.LaunchOptionsKey: Any]?,
    adding connectionOptions: UIScene.ConnectionOptions
  ) -> [UIApplication.LaunchOptionsKey: Any]? {
    var options = base ?? [:]

    if let activity = connectionOptions.userActivities.first(where: {
      $0.activityType == NSUserActivityTypeBrowsingWeb
    }) {
      // The exact keys RCTLinkingManager's getInitialURL looks up.
      let activityDictionary: [String: Any] = [
        UIApplication.LaunchOptionsKey.userActivityType.rawValue: activity.activityType,
        "UIApplicationLaunchOptionsUserActivityKey": activity,
      ]
      options[.userActivityDictionary] = activityDictionary
    } else if let url = connectionOptions.urlContexts.first?.url {
      options[.url] = url
    }

    return options.isEmpty ? nil : options
  }
}
