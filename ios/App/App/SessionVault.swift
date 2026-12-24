import Foundation
import os
import Security

/// The signed-in session, kept in the iPhone's Keychain (this phone only, never in a backup on another one).
/// Nothing on the iPhone reads it yet: it is what CarPlay will need for Liked and Playlists.
enum SessionVault {
    private static let log = Logger(subsystem: "com.spottventures.onus", category: "session")
    private static let place: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.spottventures.onus.session",
        kSecAttrAccount as String: "supabase"
    ]

    static func save(access: String?, refresh: String?, expiresAt: Double) {
        guard let access, let refresh, !access.isEmpty, !refresh.isEmpty,
              let data = try? JSONSerialization.data(withJSONObject: ["access": access, "refresh": refresh, "expires_at": expiresAt]) else {
            SecItemDelete(place as CFDictionary)
            return
        }
        let value: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(place as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(place.merging(value) { _, new in new } as CFDictionary, nil)
        }
        if status != errSecSuccess { log.error("could not keep the session: \(status)") }
    }
}
