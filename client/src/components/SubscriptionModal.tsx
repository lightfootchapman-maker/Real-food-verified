import { useEffect, useState } from "react";
import { fetchBillingConfig, startDemoSubscription, type BillingPlan } from "../api";
import {
  APPLE_RENEWAL_DISCLOSURE,
  PRIVACY_URL,
  TERMS_URL,
  applyPlusEntitlement,
  getPlusProducts,
  isNativeIOS,
  productIdForPlan,
  purchasePlus,
  restorePlusPurchases,
  type StoreProduct,
} from "../storekit";
import { ModalPortal } from "./ModalPortal";

type Props = {
  onClose: () => void;
  onSubscribed: (token: string, plan: string, trialEndsAt?: string | null) => void;
};

function priceLabelFor(plan: "monthly" | "annual", products: StoreProduct[]) {
  const productId = productIdForPlan(plan);
  const live = products.find((item) => item.productId === productId)?.displayPrice;
  if (live) return plan === "annual" ? `${live} / year` : `${live} / month`;
  return plan === "annual" ? "$25 / year" : "$3.99 / month";
}

export function SubscriptionModal({ onClose, onSubscribed }: Props) {
  const nativeIOS = isNativeIOS();
  const [plans, setPlans] = useState<BillingPlan[]>([
    { id: "monthly", label: "Monthly", priceLabel: "$3.99 / month", detail: "Add spots whenever you find them." },
    { id: "annual", label: "Annual", priceLabel: "$25 / year", detail: "Saves ~48% compared with paying monthly, about $2.08/mo.", savingsLabel: "Saves ~48%", monthlyEquivalentLabel: "~$2.08/mo" },
  ]);
  const [plan, setPlan] = useState<"monthly" | "annual">("annual");
  const [note, setNote] = useState(
    nativeIOS
      ? "Real Food Verified Plus is billed through the App Store."
      : "Preview mode: demo membership unlocks submissions instantly.",
  );
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (nativeIOS) {
      void getPlusProducts()
        .then((products) => {
          if (!products.length) return;
          setPlans((current) =>
            current.map((item) => ({
              ...item,
              priceLabel: priceLabelFor(item.id, products),
            })),
          );
        })
        .catch(() => undefined);
      return;
    }
    fetchBillingConfig()
      .then((config) => {
        if (config.plans?.length) setPlans(config.plans);
        if (config.note) setNote(config.note);
      })
      .catch(() => undefined);
  }, [nativeIOS]);

  function finishEntitlement(result: { active?: boolean; plan?: string; productId?: string; expirationDate?: string; isTrial?: boolean; cancelled?: boolean; pending?: boolean }) {
    if (result.cancelled) return;
    if (result.pending) {
      setStatus("This purchase is pending approval. Plus unlocks when the App Store confirms it.");
      return;
    }
    const sub = applyPlusEntitlement({
      active: Boolean(result.active),
      plan: result.plan,
      expirationDate: result.expirationDate,
      isTrial: result.isTrial,
      productId: result.productId,
    });
    if (!sub) {
      setError("The App Store did not confirm an active Plus subscription.");
      return;
    }
    onSubscribed(sub.token, sub.plan, sub.trialEndsAt);
  }

  async function subscribe() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (nativeIOS) {
        const result = await purchasePlus(productIdForPlan(plan));
        finishEntitlement(result);
        return;
      }
      const result = await startDemoSubscription(plan);
      onSubscribed(result.token, result.plan, result.trialEndsAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start membership.");
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (!nativeIOS) {
        setStatus("Restore Purchases is available in the iPhone app.");
        return;
      }
      const result = await restorePlusPurchases();
      if (!result.active) {
        setStatus("No active Real Food Verified Plus subscription was found for this Apple Account.");
        return;
      }
      finishEntitlement(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore purchases.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalPortal>
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal subscription-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="sub-title">
        <div className="detail-head">
          <div>
            <p className="eyebrow">Members only</p>
            <h2 id="sub-title">Start 3-Day Free Trial</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close subscription">
            ×
          </button>
        </div>
        <p className="sub-lead">
          Browsing the world map, scroll-through feed, filters, and search stay open to everyone.
          An active Real Food Verified membership unlocks adding places to the global map.
        </p>
        <ul className="benefit-list">
          <li>Add restaurants, raw dairy farms, farmers markets, and organic grocers</li>
          <li>Publish your finds to the world map and scroll-through feed immediately</li>
          <li>Earn a Verified Contributor badge on the spots you add</li>
          <li>Help travelers find seed-oil-free and real-food places worldwide</li>
        </ul>
        <div className="plan-grid">
          {plans.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`plan-card ${plan === item.id ? "is-active" : ""}`}
              onClick={() => setPlan(item.id)}
            >
              <strong>{item.label}</strong>
              <span>{item.priceLabel}</span>
              <em className="plan-savings">Start 3-Day Free Trial</em>
              {item.savingsLabel && <em className="plan-savings">{item.savingsLabel} · {item.monthlyEquivalentLabel}</em>}
              <small>{item.detail}</small>
            </button>
          ))}
        </div>
        <p className="fine-print">{note}</p>
        {error && <p className="form-error">{error}</p>}
        {status && <p className="fine-print">{status}</p>}
        <div className="paywall-actions">
          <p className="renewal-terms">
            {nativeIOS
              ? APPLE_RENEWAL_DISCLOSURE
              : "Free for 3 days, then $3.99/month (or $25/year). Cancel anytime in one click in Profile before your trial ends and you won't be charged."}
          </p>
          <p className="legal-links">
            <a href={PRIVACY_URL} target="_blank" rel="noreferrer">Privacy Policy</a>
            <a href={TERMS_URL} target="_blank" rel="noreferrer">Terms of Use</a>
          </p>
          <button type="button" className="btn btn-primary" onClick={() => void subscribe()} disabled={busy}>
            {busy ? "Starting trial…" : "Start 3-Day Free Trial"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void restore()} disabled={busy}>
            Restore Purchases
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
