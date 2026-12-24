import Capacitor
import UIKit
import WebKit

/// The one screen of the iPhone app: the ONUS pages, plus the phone's own parts they can call.
final class OnusViewController: CAPBridgeViewController {
    private var calm: CalmNavigation?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(OnusPlayerPlugin())
        bridge?.registerPluginInstance(OnusFoldPlugin())
        bridge?.registerPluginInstance(OnusSignInPlugin())
        guard let web = webView else { return }
        web.underPageBackgroundColor = UIColor(named: "Night")
        // iPhones have no Back button: a swipe from the left edge goes back, like in other apps.
        web.allowsBackForwardNavigationGestures = true
        web.configuration.userContentController.addUserScript(Self.edgeToEdge)
        if #available(iOS 26.0, *) {
            // iOS blurs whatever scrolls under the clock. The app draws its own top edge.
            for edge in [web.scrollView.topEdgeEffect, web.scrollView.bottomEdgeEffect, web.scrollView.leftEdgeEffect, web.scrollView.rightEdgeEffect] { edge.isHidden = true }
        }
        if let capacitor = web.navigationDelegate as? (NSObject & WKNavigationDelegate) {
            let calm = CalmNavigation(capacitor)
            self.calm = calm
            web.navigationDelegate = calm
        }
    }

    /// The page fills the whole screen and is told how much room the clock, the camera and the home bar need. Safari only
    /// does this for pages that ask with viewport-fit=cover, and the website doesn't, so the app asks for it.
    private static let edgeToEdge = WKUserScript(source: """
    (function () {
      function ask() {
        var m = document.querySelector('meta[name="viewport"]');
        if (!m) return false;
        if (m.content.indexOf('viewport-fit') < 0) m.content += ', viewport-fit=cover';
        return true;
      }
      if (ask()) return;
      var watch = new MutationObserver(function () { if (ask()) watch.disconnect(); });
      watch.observe(document, { childList: true, subtree: true });
    })();
    """, injectionTime: .atDocumentStart, forMainFrameOnly: true)

    override func viewDidLoad() {
        super.viewDidLoad()
        OnusLinks.shared.attach(self)
    }
}

/// Capacitor shows the "no connection" page whenever a load ends early, also when it only ended because the next page was
/// asked for (a quick tap, a link from outside, a sign-in coming back). This keeps those from it and passes on the rest.
private final class CalmNavigation: NSObject, WKNavigationDelegate {
    private let inner: NSObject & WKNavigationDelegate

    init(_ inner: NSObject & WKNavigationDelegate) { self.inner = inner }

    override func responds(to selector: Selector!) -> Bool { super.responds(to: selector) || inner.responds(to: selector) }
    override func forwardingTarget(for selector: Selector!) -> Any? { inner }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if !Self.onlyReplaced(error) { inner.webView?(webView, didFail: navigation, withError: error) }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if !Self.onlyReplaced(error) { inner.webView?(webView, didFailProvisionalNavigation: navigation, withError: error) }
    }

    /// Cancelled for another load, or handed to another app (WebKit's "frame load interrupted").
    private static func onlyReplaced(_ error: Error) -> Bool {
        let e = error as NSError
        return (e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled) || (e.domain == "WebKitErrorDomain" && e.code == 102)
    }
}

/// onus://open/radio opens /radio on the ONUS site inside the app.
/// Only the path and the query are used, so a link can never send the app to another site.
@MainActor
final class OnusLinks {
    static let shared = OnusLinks()
    private weak var screen: OnusViewController?
    private var waiting: URL?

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
        guard let link = waiting, let web = screen?.webView, let target = target(link) else { return }
        waiting = nil
        web.load(URLRequest(url: target))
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

    #if DEBUG
    /// What the page itself sees: its size, the room iOS asks for on each side, and the shape and fold the app drew for.
    func debugPage() {
        let ask = """
        (function(){var d=document.createElement('div');d.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
        document.body.appendChild(d);var c=getComputedStyle(d),r=[c.paddingTop,c.paddingRight,c.paddingBottom,c.paddingLeft].join(' ');d.remove();
        return location.pathname+' '+innerWidth+'x'+innerHeight+' safe '+r+' '+JSON.stringify(document.documentElement.dataset)+' fold '+document.documentElement.style.cssText})()
        """
        screen?.webView?.evaluateJavaScript(ask) { answer, error in
            PlayerEngine.log.notice("page: \(String(describing: answer ?? error as Any), privacy: .public)")
        }
    }
    #endif
}
