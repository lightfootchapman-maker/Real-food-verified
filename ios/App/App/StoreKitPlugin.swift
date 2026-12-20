import Capacitor
import Foundation
import StoreKit

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "StoreKit"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getEntitlementStatus", returnType: CAPPluginReturnPromise)
    ]

    private static let monthlyId = "com.realfoodverified.plus.monthly"
    private static let yearlyId = "com.realfoodverified.plus.yearly"
    private static let productIds: Set<String> = [monthlyId, yearlyId]

    @objc func getProducts(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: Array(Self.productIds))
                let payload = products
                    .sorted { $0.id < $1.id }
                    .map { Self.productPayload($0) }
                call.resolve(["products": payload])
            } catch {
                call.reject("Could not load App Store products.")
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), Self.productIds.contains(productId) else {
            call.reject("Choose the monthly or yearly Real Food Verified Plus plan.")
            return
        }

        Task {
            do {
                let products = try await Product.products(for: [productId])
                guard let product = products.first else {
                    call.reject("This Plus plan is not available from the App Store yet.")
                    return
                }

                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    let transaction = try Self.checked(verification)
                    await transaction.finish()
                    var status = await Self.entitlementStatus()
                    status["cancelled"] = false
                    status["pending"] = false
                    call.resolve(status)
                case .userCancelled:
                    call.resolve([
                        "cancelled": true,
                        "pending": false,
                        "active": false
                    ])
                case .pending:
                    call.resolve([
                        "cancelled": false,
                        "pending": true,
                        "active": false
                    ])
                @unknown default:
                    call.reject("The App Store could not finish this purchase.")
                }
            } catch {
                call.reject("The App Store could not finish this purchase.")
            }
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve(await Self.entitlementStatus())
            } catch {
                call.reject("Could not restore App Store purchases.")
            }
        }
    }

    @objc func getEntitlementStatus(_ call: CAPPluginCall) {
        Task {
            call.resolve(await Self.entitlementStatus())
        }
    }

    private static func productPayload(_ product: Product) -> [String: Any] {
        var payload: [String: Any] = [
            "productId": product.id,
            "displayName": product.displayName,
            "description": product.description,
            "displayPrice": product.displayPrice
        ]

        if let offer = product.subscription?.introductoryOffer {
            payload["introductoryOffer"] = [
                "paymentMode": paymentModeName(offer.paymentMode),
                "periodUnit": periodUnitName(offer.period.unit),
                "periodValue": offer.period.value,
                "periodCount": offer.periodCount,
                "displayPrice": offer.displayPrice
            ]
        } else {
            payload["introductoryOffer"] = NSNull()
        }

        return payload
    }

    private static func entitlementStatus() async -> [String: Any] {
        var active = false
        var productId = ""
        var expirationDate = ""
        var isTrial = false

        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result else { continue }
            guard productIds.contains(transaction.productID) else { continue }
            if transaction.revocationDate != nil { continue }
            if let expires = transaction.expirationDate, expires < Date() { continue }

            active = true
            productId = transaction.productID
            if let expires = transaction.expirationDate {
                expirationDate = ISO8601DateFormatter().string(from: expires)
            }
            isTrial = transactionIsIntroductory(transaction)
        }

        return [
            "active": active,
            "productId": productId,
            "plan": planName(for: productId),
            "expirationDate": expirationDate,
            "isTrial": isTrial
        ]
    }

    private static func transactionIsIntroductory(_ transaction: Transaction) -> Bool {
        if #available(iOS 17.2, *) {
            return transaction.offer?.type == .introductory
        }
        return transaction.offerType == .introductory
    }

    private static func planName(for productId: String) -> String {
        if productId == yearlyId { return "annual" }
        if productId == monthlyId { return "monthly" }
        return ""
    }

    private static func paymentModeName(_ mode: Product.SubscriptionOffer.PaymentMode) -> String {
        if mode == .freeTrial { return "freeTrial" }
        if mode == .payAsYouGo { return "payAsYouGo" }
        if mode == .payUpFront { return "payUpFront" }
        return "unknown"
    }

    private static func periodUnitName(_ unit: Product.SubscriptionPeriod.Unit) -> String {
        switch unit {
        case .day:
            return "day"
        case .week:
            return "week"
        case .month:
            return "month"
        case .year:
            return "year"
        @unknown default:
            return "unknown"
        }
    }

    private static func checked<T>(_ result: VerificationResult<T>) throws -> T {
        switch result {
        case .unverified:
            throw StoreKitPluginError.unverified
        case .verified(let safe):
            return safe
        }
    }
}

private enum StoreKitPluginError: Error {
    case unverified
}
