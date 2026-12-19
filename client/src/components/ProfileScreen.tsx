import { PREF_OPTIONS, type FoodPreferences } from "../preferences";
import type { AccountUser } from "../types";

type Props = {
  prefs: FoodPreferences;
  user: AccountUser | null;
  googleReady: boolean;
  isMember: boolean;
  memberPlan: string | null;
  onChangePrefs: (prefs: FoodPreferences) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSubscribe: () => void;
  onEndMembership: () => void;
  onAddSpot: () => void;
};

export function ProfileScreen({
  prefs,
  user,
  googleReady,
  isMember,
  memberPlan,
  onChangePrefs,
  onSignIn,
  onSignOut,
  onSubscribe,
  onEndMembership,
  onAddSpot,
}: Props) {
  return (
    <div className="profile-screen">
      <p className="brand-kicker">Your standards</p>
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
                <p className="fine-print">
                  {user.preview
                    ? "Preview Google account. Real Google sign-in activates when OAuth keys are added."
                    : "Signed in with Google"}
                </p>
              </div>
            </div>
            <button type="button" className="btn btn-ghost" onClick={onSignOut}>
              Sign out
            </button>
          </>
        ) : (
          <>
            <h2>Your account</h2>
            <p className="fine-print">
              {googleReady
                ? "Continue with Google to keep saved collections, preferences, comments, and Plus on your account."
                : "Google OAuth keys are not configured yet. Continue with a preview Google account to test the signed-in flow."}
            </p>
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Continue with Google
            </button>
          </>
        )}
      </section>

      <section className="profile-card">
        <h2>Food preferences</h2>
        <p className="fine-print">
          {user ? "These preferences are saved to your account." : "These preferences stay on this device until you sign in."}
        </p>
        {!user && (
          <button type="button" className="btn btn-secondary" onClick={onSignIn}>
            Continue with Google to sync preferences
          </button>
        )}
        <div className="pref-grid">
          {PREF_OPTIONS.map((option) => (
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
            ? `Plus preview is active${memberPlan ? ` · ${memberPlan}` : ""}. You can add a restaurant or spot.`
            : "Browsing, maps, scanning, and saving stay open. Adding a restaurant or spot requires Real Food Verified Plus."}
        </p>
        <div className="scan-actions">
          {!user ? (
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Continue with Google to manage Plus
            </button>
          ) : isMember ? (
            <button type="button" className="btn btn-ghost" onClick={onEndMembership}>
              End Plus preview
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onSubscribe}>
              Preview Plus
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onAddSpot}>
            Add a restaurant or spot
          </button>
        </div>
      </section>
    </div>
  );
}
