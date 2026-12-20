import { evidenceLevel, verificationPill } from "../evidence";
import { ShieldIcon, type ShieldKind } from "../icons";
import type { Place } from "../types";

type BadgePlace = Pick<Place, "source" | "verificationTags" | "rfvVerified" | "verificationStatus" | "communityReported" | "seedOilFreeLevel">;

export function shieldKind(place: BadgePlace): ShieldKind {
  if (place.rfvVerified) return "platinum";
  const level = evidenceLevel(place);
  if (level === "Business Confirmed") return "confirmed";
  if (level === "Community Reported") return "community";
  if (level === "Public Directory") return "directory";
  return "unverified";
}

export function VerificationBadge({ place, compact = false }: { place: BadgePlace; compact?: boolean }) {
  const pill = verificationPill(place);
  const kind = shieldKind(place);
  return (
    <span className={`verify-badge verify-badge-${kind} ${compact ? "is-compact" : ""}`}>
      <ShieldIcon kind={kind} size={compact ? 16 : 18} title={pill} />
      <span>{pill}</span>
    </span>
  );
}
