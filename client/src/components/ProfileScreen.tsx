import { PREF_OPTIONS, type FoodPreferences } from "../preferences";

type Props = {
  prefs: FoodPreferences;
  isMember: boolean;
  memberPlan: string | null;
  onChangePrefs: (prefs: FoodPreferences) => void;
  onSubscribe: () => void;
  onEndMembership: () => void;
  onAddSpot: () => void;
};

export function ProfileScreen({ prefs, isMember, memberPlan, onChangePrefs, onSubscribe, onEndMembership, onAddSpot }: Props) {
  return (
    <div className="profile-screen">
      <p className="brand-kicker">Your standards</p>
      <h1>Profile</h1>
      <section className="profile-card">
        <h2>Food preferences</h2>
        <p className="fine-print">These preferences shape Discover and stay on this device.</p>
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
          {isMember ? (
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
