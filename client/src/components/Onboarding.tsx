import { Ban, Beef, CandyOff, Egg, Leaf, Milk, WheatOff } from "lucide-react";
import { STANDARD_OPTIONS, type FoodPreferences } from "../preferences";
import { ModalPortal } from "./ModalPortal";

const ICONS = {
  avoidSeedOils: Ban,
  organic: Leaf,
  rawMilk: Milk,
  grassFedBeef: Beef,
  eggs: Egg,
  cornSoyFree: WheatOff,
  avoidSugar: CandyOff,
} as const;

export function Onboarding({
  prefs,
  onChange,
  onDone,
  onSkip,
}: {
  prefs: FoodPreferences;
  onChange: (prefs: FoodPreferences) => void;
  onDone: () => void;
  onSkip: () => void;
}) {
  return (
    <ModalPortal>
    <div className="modal-backdrop">
      <section className="modal onboarding-modal" role="dialog" aria-labelledby="onboarding-title">
        <p className="brand-kicker">Real Food. Real Transparency.</p>
        <h2 id="onboarding-title">What are your food standards?</h2>
        <p>Choose the standards Real Food Verified should use for Discover, scans, and alternatives. You can change these anytime in Profile.</p>
        <div className="standard-grid">
          {STANDARD_OPTIONS.map((option) => {
            const Icon = ICONS[option.key as keyof typeof ICONS];
            const selected = Boolean(prefs[option.key]);
            return (
              <button
                key={option.key}
                type="button"
                className={`standard-card ${selected ? "is-selected" : ""}`}
                aria-pressed={selected}
                onClick={() => onChange({ ...prefs, [option.key]: !prefs[option.key] })}
              >
                <Icon size={22} aria-hidden="true" />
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
        <div className="scan-actions">
          <button type="button" className="btn btn-primary" onClick={onDone}>
            Save standards
          </button>
          <button type="button" className="btn btn-ghost" onClick={onSkip}>
            Skip for now
          </button>
        </div>
      </section>
    </div>
    </ModalPortal>
  );
}
