import { useEffect, useState } from "react";
import { fetchBillingConfig, startDemoSubscription, type BillingPlan } from "../api";
import { ModalPortal } from "./ModalPortal";

type Props = {
  onClose: () => void;
  onSubscribed: (token: string, plan: string, trialEndsAt?: string | null) => void;
};

export function SubscriptionModal({ onClose, onSubscribed }: Props) {
  const [plans, setPlans] = useState<BillingPlan[]>([
    { id: "monthly", label: "Monthly", priceLabel: "$3.99 / month", detail: "Add spots whenever you find them." },
    { id: "annual", label: "Annual", priceLabel: "$25 / year", detail: "Saves ~48% compared with paying monthly, about $2.08/mo.", savingsLabel: "Saves ~48%", monthlyEquivalentLabel: "~$2.08/mo" },
  ]);
  const [plan, setPlan] = useState<"monthly" | "annual">("annual");
  const [note, setNote] = useState("Preview mode: demo membership unlocks submissions instantly.");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchBillingConfig()
      .then((config) => {
        if (config.plans?.length) setPlans(config.plans);
        if (config.note) setNote(config.note);
      })
      .catch(() => undefined);
  }, []);

  async function subscribe() {
    setBusy(true);
    setError("");
    try {
      const result = await startDemoSubscription(plan);
      onSubscribed(result.token, result.plan, result.trialEndsAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start membership.");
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
        <p className="renewal-terms">
          Free for 3 days, then $3.99/month (or $25/year). Cancel anytime in one click in Profile before your trial ends and you won&apos;t be charged.
        </p>
        <button type="button" className="btn btn-primary" onClick={subscribe} disabled={busy}>
          {busy ? "Starting trial…" : "Start 3-Day Free Trial"}
        </button>
      </div>
    </div>
    </ModalPortal>
  );
}
