import Capacitor
import UIKit

@objc(RFVBridgeViewController)
public class RFVBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(GoogleOAuthPlugin())
        bridge?.registerPluginInstance(AppleSignInPlugin())
        bridge?.registerPluginInstance(StoreKitPlugin())
    }
}
