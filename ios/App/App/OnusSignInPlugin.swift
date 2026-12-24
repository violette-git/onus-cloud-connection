import AuthenticationServices
import Capacitor

/// Signing in with Google, GitHub and the others: the page hands over the address, iOS opens it in its own secure sign-in
/// window (Google refuses to sign anyone in inside an app's page), and the onus:// address it ends on goes back to the page.
@objc(OnusSignInPlugin)
final class OnusSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    let identifier = "OnusSignInPlugin"
    let jsName = "OnusSignIn"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)]

    private var session: ASWebAuthenticationSession?

    /// { url } in, { url: "onus://open/auth/callback?..." } out. Rejects with code CANCELLED when the person closes the window.
    @objc func open(_ call: CAPPluginCall) {
        guard let text = call.getString("url"), let url = URL(string: text), url.scheme == "https" else {
            call.reject("url must be an https address")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.session?.cancel()
            let next = ASWebAuthenticationSession(url: url, callbackURLScheme: "onus") { [weak self] back, error in
                self?.session = nil
                if let back, back.host == "open", back.path == "/auth/callback" {
                    call.resolve(["url": back.absoluteString])
                } else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
                    call.reject("closed before the sign-in finished", "CANCELLED")
                } else {
                    call.reject(error?.localizedDescription ?? "unexpected answer", "FAILED")
                }
            }
            next.presentationContextProvider = self
            self.session = next
            if !next.start() {
                self.session = nil
                call.reject("the sign-in window did not open", "FAILED")
            }
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated { bridge?.viewController?.view.window ?? ASPresentationAnchor() }
    }
}
