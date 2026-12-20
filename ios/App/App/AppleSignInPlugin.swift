import AuthenticationServices
import Capacitor
import UIKit

@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    private var pendingCall: CAPPluginCall?
    private var authController: ASAuthorizationController?

    @objc func signIn(_ call: CAPPluginCall) {
        if pendingCall != nil {
            call.reject("Sign in with Apple is already in progress.")
            return
        }

        pendingCall = call
        call.keepAlive = true

        DispatchQueue.main.async {
            let provider = ASAuthorizationAppleIDProvider()
            let request = provider.createRequest()
            request.requestedScopes = [.fullName, .email]

            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            self.authController = controller
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        if let window = bridge?.viewController?.view.window {
            return window
        }
        let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
        return windows.first(where: { $0.isKeyWindow }) ?? windows.first ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential else {
            finish(reject: "Apple did not return a sign-in credential.")
            return
        }

        let identityToken = credential.identityToken.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        if identityToken.isEmpty || credential.user.isEmpty {
            finish(reject: "Apple did not return a sign-in token.")
            return
        }

        let formatter = PersonNameComponentsFormatter()
        formatter.style = .default
        let fullName = credential.fullName.map { formatter.string(from: $0).trimmingCharacters(in: .whitespacesAndNewlines) } ?? ""

        finish(result: [
            "identityToken": identityToken,
            "userId": credential.user,
            "email": credential.email ?? "",
            "fullName": fullName
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let nsError = error as NSError
        if nsError.domain == ASAuthorizationError.errorDomain && nsError.code == ASAuthorizationError.canceled.rawValue {
            finish(reject: "Sign in with Apple was cancelled.")
            return
        }
        finish(reject: "Sign in with Apple could not finish.")
    }

    private func finish(result: [String: String]) {
        DispatchQueue.main.async {
            let call = self.pendingCall
            self.pendingCall = nil
            self.authController = nil
            call?.resolve(result.mapValues { $0 as Any })
            call?.keepAlive = false
        }
    }

    private func finish(reject message: String) {
        DispatchQueue.main.async {
            let call = self.pendingCall
            self.pendingCall = nil
            self.authController = nil
            call?.reject(message)
            call?.keepAlive = false
        }
    }
}
