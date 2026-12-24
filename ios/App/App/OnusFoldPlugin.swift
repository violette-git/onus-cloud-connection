import Capacitor
import UIKit

/// Tells the page where the fold of an iPhone Duo crosses the app (contract: src/native/onusFold.ts).
/// Needs iOS 27.1. On every other iPhone it says "none" and never sends anything.
@objc(OnusFoldPlugin)
final class OnusFoldPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "OnusFoldPlugin"
    let jsName = "OnusFold"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise)]

    private var fold = Fold.none

    struct Fold: Equatable {
        var posture = "none"
        var crease: String?
        var frame = CGRect.zero
        static let none = Fold()

        var json: [String: Any] {
            [
                "posture": posture,
                "crease": crease ?? NSNull(),
                // The page's own pixels are the web view's points: nothing zooms the page.
                "left": Double(frame.minX), "top": Double(frame.minY),
                "width": Double(frame.width), "height": Double(frame.height)
            ]
        }
    }

    override func load() {
        #if canImport(UIKit, _version: 9127.0.85)
        DispatchQueue.main.async { [weak self] in
            guard let self, #available(iOS 27.1, *), let web = self.webView else { return }
            let watcher = FoldWatcher(frame: web.bounds)
            watcher.onChange = { [weak self] next in self?.changed(next) }
            web.addSubview(watcher)
        }
        #endif
    }

    @objc func get(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.fold.json) }
    }

    private func changed(_ next: Fold) {
        guard next != fold else { return }
        fold = next
        CAPLog.print("OnusFold \(next.posture) \(next.crease ?? "-") \(next.frame)")
        notifyListeners("fold", data: next.json)
    }
}

#if canImport(UIKit, _version: 9127.0.85)
/// An empty view as big as the page. iOS lays it out again whenever a reserved region it read has changed.
@available(iOS 27.1, *)
private final class FoldWatcher: UIView {
    var onChange: ((OnusFoldPlugin.Fold) -> Void)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
    }

    required init?(coder: NSCoder) { nil }

    override static var requiresConstraintBasedLayout: Bool { true }

    override func updateConstraints() {
        look()
        super.updateConstraints()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        look()
    }

    private func look() {
        // Open flat, iOS calls the fold inactive but still says where it is.
        let all = reservedRegions(kind: .division, options: .includeInactive)
        guard let region = all.first(where: \.isActive) ?? all.first else {
            tell(.none)
            return
        }
        // The crease itself, without the room iOS adds around it for buttons.
        let line = region.frame.inset(by: region.margins).intersection(bounds)
        guard !line.isNull else {
            tell(.none)
            return
        }
        tell(.init(posture: region.isActive ? "half" : "flat", crease: line.height > line.width ? "vertical" : "horizontal", frame: line))
    }

    private func tell(_ fold: OnusFoldPlugin.Fold) {
        DispatchQueue.main.async { [weak self] in self?.onChange?(fold) }
    }
}
#endif
