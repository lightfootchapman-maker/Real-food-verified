import { PREF_OPTIONS, type FoodPreferences } from "../preferences";

export function Onboarding({
  prefs,
  onChange,
  onDone,
}: {
  prefs: FoodPreferences;
  onChange: (prefs: FoodPreferences) => void;
  onDone: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <section className="modal onboarding-modal" role="dialog" aria-labelledby="onboarding-title">
        <p className="brand-kicker">Real Food. Real Transparency.</p>
        <h2 id="onboarding-title">What matters most to you?</h2>
        <p>Choose the food standards you want Real Food Verified to prioritize.</p>
        <div className="pref-grid">
          {PREF_OPTIONS.map((option) => (
            <label key={option.key} className="check">
              <input
                type="checkbox"
                checked={prefs[option.key]}
                onChange={() => onChange({ ...prefs, [option.key]: !prefs[option.key] })}
              />
              {option.label}
            </label>
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={onDone}>
          Start discovering
        </button>
      </section>
    </div>
  );
}
