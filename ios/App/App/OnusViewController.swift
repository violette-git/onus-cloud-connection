import Capacitor
import UIKit
import WebKit

/// The one screen of the iPhone app: the ONUS pages, plus the phone's own parts they can call.
final class OnusViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(OnusPlayerPlugin())
        bridge?.registerPluginInstance(OnusFoldPlugin())
        bridge?.registerPluginInstance(OnusSignInPlugin())
        webView?.underPageBackgroundColor = UIColor(named: "Night")
        // iPhones have no Back button: a swipe from the left edge goes back, like in other apps.
        webView?.allowsBackForwardNavigationGestures = true
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        OnusLinks.shared.attach(self)
    }
}

/// onus://open/radio opens /radio on the ONUS site inside the app.
/// Only the path and the query are used, so a link can never send the app to another site.
@MainActor
final class OnusLinks {
    static let shared = OnusLinks()
    private weak var screen: OnusViewController?
    private var waiting: URL?
    private var loading: Task<Void, Never>?

    func attach(_ vc: OnusViewController) {
        screen = vc
        follow()
        #if DEBUG
        OnusDebug.runLaunchSteps()
        #endif
    }

    func open(_ url: URL) {
        guard url.scheme == "onus" else { return }
        #if DEBUG
        if url.host == "debug" { OnusDebug.run(url); return }
        #endif
        guard url.host == "open" else { return }
        waiting = url
        follow()
    }

    private func follow() {
        guard waiting != nil, screen != nil else { return }
        loading?.cancel()
        loading = Task { [weak self] in
            // A page that is still loading must finish first: Capacitor shows the "no connection" page when a load is
            // cut off, also when it was cut off by the next one.
            for _ in 0..<40 {
                guard self?.screen?.webView?.isLoading == true else { break }
                try? await Task.sleep(nanoseconds: 200_000_000)
                if Task.isCancelled { return }
            }
            guard let self, let link = self.waiting, let web = self.screen?.webView, let target = self.target(link) else { return }
            self.waiting = nil
            web.load(URLRequest(url: target))
        }
    }

    private func target(_ link: URL) -> URL? {
        guard let base = screen?.bridge?.config.serverURL,
              let from = URLComponents(url: link, resolvingAgainstBaseURL: false),
              var to = URLComponents(url: base, resolvingAgainstBaseURL: false) else { return nil }
        let path = from.percentEncodedPath
        to.percentEncodedPath = path.hasPrefix("/") && !path.hasPrefix("//") ? path : "/"
        to.percentEncodedQuery = from.percentEncodedQuery
        to.fragment = nil
        return to.url
    }
}
