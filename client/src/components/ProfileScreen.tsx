import { useEffect, useState } from "react";
import { fetchBillingConfig, type BillingPlan } from "../api";
import { isOwnerAccount } from "../owner";
import {
  APPLE_RENEWAL_DISCLOSURE,
  APPLE_SUBSCRIPTIONS_URL,
  PRIVACY_URL,
  SUPPORT_URL,
  TERMS_URL,
  applyPlusEntitlement,
  isNativeIOS,
  restorePlusPurchases,
} from "../storekit";
import { Ban, Beef, CandyOff, Egg, Leaf, Milk, WheatOff } from "lucide-react";
import { PREF_OPTIONS, STANDARD_OPTIONS, type FoodPreferences } from "../preferences";

const STANDARD_ICONS = {
  avoidSeedOils: Ban,
  organic: Leaf,
  rawMilk: Milk,
  grassFedBeef: Beef,
  eggs: Egg,
  cornSoyFree: WheatOff,
  avoidSugar: CandyOff,
} as const;
import type { AccountUser } from "../types";
import { listBlockedAuthors, unblockAuthor } from "../moderation";
import { DeleteAccountModal } from "./DeleteAccountModal";
import { useModerationTick } from "./ContentModeration";
import type { VerificationRequest } from "../verifiedStore";

type Props = {
  prefs: FoodPreferences;
  user: AccountUser | null;
  isMember: boolean;
  memberPlan: string | null;
  trialEndsAt: string | null;
  trialing: boolean;
  onChangePrefs: (prefs: FoodPreferences) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onSubscribe: () => void;
  onEndMembership: () => void;
  onRestoredMembership: (token: string, plan: string, trialEndsAt?: string | null) => void;
  onAddSpot: () => void;
  pendingRequests: VerificationRequest[];
  onApproveRequest: (request: VerificationRequest) => void;
  onRejectRequest: (request: VerificationRequest) => void;
  onOpenRequestPlace: (placeId: string) => void;
};

export function ProfileScreen({
  prefs,
  user,
  isMember,
  memberPlan,
  trialEndsAt,
  trialing,
  onChangePrefs,
  onSignIn,
  onSignOut,
  onDeleteAccount,
  onSubscribe,
  onEndMembership,
  onRestoredMembership,
  onAddSpot,
  pendingRequests,
  onApproveRequest,
  onRejectRequest,
  onOpenRequestPlace,
}: Props) {
  const owner = isOwnerAccount(user);
  const nativeIOS = isNativeIOS();
  const [restoreNote, setRestoreNote] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const moderationTick = useModerationTick();
  const blockedAuthors = listBlockedAuthors();
  const [plans, setPlans] = useState<BillingPlan[]>([
    { id: "monthly", label: "Monthly", priceLabel: "$3.99 / month", detail: "Billed monthly." },
    { id: "annual", label: "Annual", priceLabel: "$25 / year", detail: "Saves ~48% compared with paying monthly, about $2.08/mo.", savingsLabel: "Saves ~48%", monthlyEquivalentLabel: "~$2.08/mo" },
  ]);

  useEffect(() => {
    fetchBillingConfig()
      .then((config) => {
        if (config.plans?.length) setPlans(config.plans);
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="profile-screen">
      <h1>Profile</h1>

      <section className="profile-card account-card">
        {user ? (
          <>
            <div className="account-identity">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className="account-avatar" aria-hidden="true">
                  {user.name.slice(0, 1)}
                </span>
              )}
              <div>
                <h2>{user.name}</h2>
                <p>{user.email}</p>
                <p className="fine-print">{user.provider === "apple" ? "Signed in with Apple" : "Signed in with Google"}</p>
                {owner && <p className="owner-badge">Owner Account</p>}
              </div>
            </div>
            <div className="scan-actions">
              <button type="button" className="btn btn-ghost" onClick={onSignOut}>
                Sign out
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setDeleteOpen(true)}>
                Delete Account
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>Your account</h2>
            <p className="fine-print">
              Sign in with Apple or Google to save collections, sync preferences, and manage your account.
            </p>
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Sign in
            </button>
          </>
        )}
      </section>

      <section className="profile-card" data-moderation={moderationTick}>
        <h2>Blocked Users</h2>
        <p className="fine-print">Blocked authors stay hidden across reviews and comments until you unblock them.</p>
        {blockedAuthors.length === 0 ? (
          <p className="fine-print">No blocked users.</p>
        ) : (
          <ul className="blocked-list">
            {blockedAuthors.map((row) => (
              <li key={`${row.author}-${row.blockedAt}`}>
                <span>{row.author}</span>
                <button type="button" className="btn btn-ghost" onClick={() => unblockAuthor(row.author)}>
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {owner && (
        <section className="profile-card">
          <h2>Pending Verification Queue</h2>
          <p className="fine-print">Review verification requests and approve the platinum VERIFIED plate.</p>
          {pendingRequests.length === 0 ? (
            <p className="fine-print">No places are waiting for review.</p>
          ) : (
            <div className="verification-queue">
              {pendingRequests.map((request) => (
                <article key={request.id} className="verification-queue-card">
                  <button type="button" className="verification-queue-main" onClick={() => onOpenRequestPlace(request.placeId)}>
                    <strong>{request.placeName}</strong>
                    <small>
                      {[request.city, request.region].filter(Boolean).join(", ") || "Location not listed"}
                      {request.requestedBy ? ` · ${request.requestedBy}` : ""}
                    </small>
                    {request.note && <small>{request.note}</small>}
                  </button>
                  <div className="scan-actions">
                    <button type="button" className="btn btn-verified" onClick={() => onApproveRequest(request)}>
                      Approve
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => onRejectRequest(request)}>
                      Reject
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="profile-card">
        <h2>Food standards</h2>
        <p className="fine-print">
          {user ? "These standards are saved to your account." : "These standards stay on this device until you sign in."}
        </p>
        {!user && (
          <button type="button" className="btn btn-secondary" onClick={onSignIn}>
            Sign in to sync preferences
          </button>
        )}
        <div className="standard-grid">
          {STANDARD_OPTIONS.map((option) => {
            const Icon = STANDARD_ICONS[option.key as keyof typeof STANDARD_ICONS];
            const selected = Boolean(prefs[option.key]);
            return (
              <button
                key={option.key}
                type="button"
                className={`standard-card ${selected ? "is-selected" : ""}`}
                aria-pressed={selected}
                onClick={() => onChangePrefs({ ...prefs, [option.key]: !prefs[option.key], onboarded: true })}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
        {prefs.rawMilk && (
          <p className="safety-note">
            Raw milk notice: unpasteurized milk can contain harmful pathogens, even when it comes from a careful farm. Real Food Verified listing or testing information is not a guarantee of safety. Check local rules before buying or drinking raw milk.
          </p>
        )}
        <div className="pref-grid">
          {PREF_OPTIONS.slice(7).map((option) => (
            <label key={option.key} className="check">
              <input
                type="checkbox"
                checked={prefs[option.key]}
                onChange={() => onChangePrefs({ ...prefs, [option.key]: !prefs[option.key], onboarded: true })}
              />
              {option.label}
            </label>
          ))}
        </div>
      </section>

      <section className="profile-card">
        <h2>Real Food Verified Plus</h2>
        <p>
          {isMember
            ? trialing && trialEndsAt
              ? `3-Day Free Trial active — ends ${new Date(trialEndsAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}. You can add a restaurant or spot.`
              : `Plus is active${memberPlan ? ` · ${memberPlan}` : ""}. You can add a restaurant or spot.`
            : "Browsing, maps, scanning, and saving stay open. Adding a restaurant or spot requires Real Food Verified Plus."}
        </p>
        <div className="plan-grid profile-plans">
          {plans.map((item) => (
            <div key={item.id} className={`plan-card ${item.id === "annual" ? "is-active" : ""}`}>
              <strong>{item.label}</strong>
              <span>{item.priceLabel}</span>
              {!isMember && <em className="plan-savings">Start 3-Day Free Trial</em>}
              {item.savingsLabel && <em className="plan-savings">{item.savingsLabel} · {item.monthlyEquivalentLabel}</em>}
              <small>{item.detail}</small>
            </div>
          ))}
        </div>
        {!isMember && (
          <p className="renewal-terms">
            {nativeIOS
              ? APPLE_RENEWAL_DISCLOSURE
              : "Free for 3 days, then $3.99/month (or $25/year). Cancel anytime in one click in Profile before your trial ends and you won't be charged."}
          </p>
        )}
        <p className="legal-links">
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">Privacy Policy</a>
          <a href={TERMS_URL} target="_blank" rel="noreferrer">Terms of Use</a>
          <a href={SUPPORT_URL} target="_blank" rel="noreferrer">Support</a>
        </p>
        {restoreNote && <p className="fine-print">{restoreNote}</p>}
        <div className="scan-actions">
          {!user ? (
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Sign in to manage Plus
            </button>
          ) : isMember ? (
            nativeIOS ? (
              <a className="btn btn-ghost" href={APPLE_SUBSCRIPTIONS_URL} target="_blank" rel="noreferrer">
                Manage Subscription
              </a>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={onEndMembership}>
                Cancel Trial / Subscription
              </button>
            )
          ) : (
            <button type="button" className="btn btn-primary" onClick={onSubscribe}>
              Start 3-Day Free Trial
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (!nativeIOS) {
                setRestoreNote("Restore Purchases is available in the iPhone app.");
                return;
              }
              void restorePlusPurchases()
                .then((result) => {
                  const sub = applyPlusEntitlement(result);
                  if (!sub) {
                    setRestoreNote("No active Real Food Verified Plus subscription was found for this Apple Account.");
                    return;
                  }
                  setRestoreNote("");
                  onRestoredMembership(sub.token, sub.plan, sub.trialEndsAt);
                })
                .catch((err) => {
                  setRestoreNote(err instanceof Error ? err.message : "Could not restore purchases.");
                });
            }}
          >
            Restore Purchases
          </button>
          <button type="button" className="btn btn-secondary" onClick={onAddSpot}>
            Add a restaurant or spot
          </button>
        </div>
      </section>
      {deleteOpen && user && (
        <DeleteAccountModal
          busy={deleteBusy}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={() => {
            setDeleteBusy(true);
            onDeleteAccount();
          }}
        />
      )}
    </div>
  );
}
