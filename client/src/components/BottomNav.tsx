import { Bookmark, Compass, House, ScanLine, User } from "lucide-react";
import { tapHaptic } from "../haptics";
import type { AppTab } from "../types";

const TABS: { id: AppTab; label: string; Icon: typeof House }[] = [
  { id: "discover", label: "Discover", Icon: House },
  { id: "map", label: "Map", Icon: Compass },
  { id: "scan", label: "Scan", Icon: ScanLine },
  { id: "saved", label: "Saved", Icon: Bookmark },
  { id: "profile", label: "Profile", Icon: User },
];

export function BottomNav({ tab, onChange }: { tab: AppTab; onChange: (tab: AppTab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Primary">
      {TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`bottom-nav-btn ${tab === item.id ? "is-active" : ""} ${item.id === "scan" ? "is-scan" : ""}`}
          aria-current={tab === item.id ? "page" : undefined}
          onClick={() => {
            tapHaptic();
            onChange(item.id);
          }}
        >
          <span className="bottom-nav-icon" aria-hidden="true">
            <item.Icon size={item.id === "scan" ? 24 : 22} strokeWidth={2.2} />
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
