import SwiftUI
import Capacitor

@main
struct OnusApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            ZStack {
                // Behind the page on every edge, so a fold, a turn or a slow first load never shows a black or white bar.
                Color("Night")
                CapacitorView()
            }
            .ignoresSafeArea()
            .onOpenURL { url in
                SceneDelegateProxy.shared.handle(openURL: url)
                OnusLinks.shared.open(url)
            }
        }
    }
}
