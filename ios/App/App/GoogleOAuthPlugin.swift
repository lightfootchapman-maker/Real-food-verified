import AuthenticationServices
import Capacitor
import CryptoKit
import Foundation
import UIKit

@objc(GoogleOAuthPlugin)
public class GoogleOAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "GoogleOAuthPlugin"
    public let jsName = "GoogleOAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    private let clientId = "817945514411-0aqo562fe0ln30970b23ghv1r75114a4.apps.googleusercontent.com"
    private let callbackScheme = "com.googleusercontent.apps.817945514411-0aqo562fe0ln30970b23ghv1r75114a4"
    private var redirectUri: String { "\(callbackScheme):/oauth2redirect" }

    private var authSession: ASWebAuthenticationSession?
    private var pendingCall: CAPPluginCall?
    private var codeVerifier = ""
    private var expectedState = ""

    @objc func signIn(_ call: CAPPluginCall) {
        if pendingCall != nil {
            call.reject("Google sign-in is already in progress.")
            return
        }

        codeVerifier = Self.randomURLSafe(32)
        expectedState = Self.randomURLSafe(24)
        let challenge = Self.codeChallenge(for: codeVerifier)

        var components = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")
        components?.queryItems = [
            URLQueryItem(name: "client_id", value: clientId),
            URLQueryItem(name: "redirect_uri", value: redirectUri),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "scope", value: "openid email profile"),
            URLQueryItem(name: "code_challenge", value: challenge),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "state", value: expectedState),
            URLQueryItem(name: "prompt", value: "select_account")
        ]

        guard let authURL = components?.url else {
            call.reject("Google sign-in could not start.")
            return
        }

        pendingCall = call
        call.keepAlive = true

        DispatchQueue.main.async {
            let session = self.makeAuthSession(url: authURL)
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.authSession = session
            if !session.start() {
                self.finish(reject: "Google sign-in could not open.")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        if let window = bridge?.viewController?.view.window {
            return window
        }
        let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
        return windows.first(where: { $0.isKeyWindow }) ?? windows.first ?? ASPresentationAnchor()
    }

    private func makeAuthSession(url: URL) -> ASWebAuthenticationSession {
        let completion: (URL?, Error?) -> Void = { [weak self] callbackURL, error in
            self?.handleCallback(url: callbackURL, error: error)
        }
        if #available(iOS 17.4, *) {
            return ASWebAuthenticationSession(url: url, callback: .customScheme(callbackScheme), completionHandler: completion)
        }
        return ASWebAuthenticationSession(url: url, callbackURLScheme: callbackScheme, completionHandler: completion)
    }

    private func handleCallback(url: URL?, error: Error?) {
        if let error = error as NSError? {
            if error.domain == ASWebAuthenticationSessionErrorDomain && error.code == ASWebAuthenticationSessionError.canceledLogin.rawValue {
                finish(reject: "Google sign-in was cancelled.")
            } else {
                finish(reject: "Google sign-in could not finish.")
            }
            return
        }

        guard let url = url, let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            finish(reject: "Google did not return a sign-in response.")
            return
        }

        let items = components.queryItems ?? []
        let value = { (name: String) -> String in
            items.first(where: { $0.name == name })?.value ?? ""
        }

        if !value("error").isEmpty {
            finish(reject: value("error") == "access_denied" ? "Google sign-in was cancelled." : "Google sign-in failed.")
            return
        }

        let state = value("state")
        let code = value("code")
        if state.isEmpty || state != expectedState {
            finish(reject: "Google sign-in could not be verified. Try again.")
            return
        }
        if code.isEmpty {
            finish(reject: "Google did not return a sign-in code.")
            return
        }

        exchangeCode(code)
    }

    private func exchangeCode(_ code: String) {
        guard let tokenURL = URL(string: "https://oauth2.googleapis.com/token") else {
            finish(reject: "Google sign-in could not finish.")
            return
        }

        var request = URLRequest(url: tokenURL)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let body = [
            "code": code,
            "client_id": clientId,
            "redirect_uri": redirectUri,
            "grant_type": "authorization_code",
            "code_verifier": codeVerifier
        ]
        request.httpBody = body
            .map { key, value in "\(Self.formEncode(key))=\(Self.formEncode(value))" }
            .joined(separator: "&")
            .data(using: .utf8)

        URLSession.shared.dataTask(with: request) { [weak self] data, _, error in
            guard let self = self else { return }
            if error != nil || data == nil {
                self.finish(reject: "Google sign-in failed while exchanging the sign-in code.")
                return
            }
            guard
                let payload = try? JSONSerialization.jsonObject(with: data!) as? [String: Any]
            else {
                self.finish(reject: "Google sign-in failed while exchanging the sign-in code.")
                return
            }
            if let idToken = payload["id_token"] as? String, let profile = Self.profile(fromIdToken: idToken) {
                self.finish(profile: profile)
                return
            }
            if let accessToken = payload["access_token"] as? String {
                self.fetchUserInfo(accessToken)
                return
            }
            let detail = (payload["error_description"] as? String) ?? (payload["error"] as? String)
            self.finish(reject: detail?.isEmpty == false ? detail! : "Google did not return an account profile.")
        }.resume()
    }

    private func fetchUserInfo(_ accessToken: String) {
        guard let url = URL(string: "https://openidconnect.googleapis.com/v1/userinfo") else {
            finish(reject: "Google did not return an account profile.")
            return
        }
        var request = URLRequest(url: url)
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            guard let self = self else { return }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard
                status == 200,
                let data = data,
                let payload = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                let email = payload["email"] as? String,
                let sub = payload["sub"] as? String,
                Self.emailIsVerified(payload["email_verified"])
            else {
                self.finish(reject: "Google did not return an account profile.")
                return
            }
            self.finish(profile: [
                "email": email,
                "name": (payload["name"] as? String) ?? email,
                "picture": (payload["picture"] as? String) ?? "",
                "sub": sub
            ])
        }.resume()
    }

    private func finish(profile: [String: String]) {
        DispatchQueue.main.async {
            let call = self.pendingCall
            self.pendingCall = nil
            self.authSession = nil
            call?.resolve(profile.mapValues { $0 as Any })
            call?.keepAlive = false
        }
    }

    private func finish(reject message: String) {
        DispatchQueue.main.async {
            let call = self.pendingCall
            self.pendingCall = nil
            self.authSession = nil
            call?.reject(message)
            call?.keepAlive = false
        }
    }

    private static func profile(fromIdToken token: String) -> [String: String]? {
        let parts = token.split(separator: ".")
        guard parts.count >= 2 else { return nil }
        var payload = String(parts[1]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        let padding = (4 - payload.count % 4) % 4
        payload += String(repeating: "=", count: padding)
        guard
            let data = Data(base64Encoded: payload),
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let email = json["email"] as? String,
            let sub = json["sub"] as? String,
            emailIsVerified(json["email_verified"])
        else {
            return nil
        }
        return [
            "email": email,
            "name": (json["name"] as? String) ?? email,
            "picture": (json["picture"] as? String) ?? "",
            "sub": sub
        ]
    }

    private static func emailIsVerified(_ value: Any?) -> Bool {
        if let flag = value as? Bool { return flag }
        if let flag = value as? String { return flag.lowercased() == "true" }
        return value == nil
    }

    private static func randomURLSafe(_ byteCount: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: byteCount)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return base64URL(Data(bytes))
    }

    private static func codeChallenge(for verifier: String) -> String {
        let digest = SHA256.hash(data: Data(verifier.utf8))
        return base64URL(Data(digest))
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private static func formEncode(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }
}
