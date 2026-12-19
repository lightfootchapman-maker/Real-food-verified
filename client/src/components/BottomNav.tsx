import type { AppTab } from "../types";

const TABS: { id: AppTab; label: string }[] = [
  { id: "discover", label: "Discover" },
  { id: "map", label: "Map" },
  { id: "scan", label: "Scan" },
  { id: "saved", label: "Saved" },
  { id: "profile", label: "Profile" },
];

function TabIcon({ id }: { id: AppTab }) {
  if (id === "scan") {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M5 8V5h3M16 5h3v3M19 16v3h-3M8 19H5v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M8 12h8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  const paths: Record<Exclude<AppTab, "scan">, string> = {
    discover: "M4 11.5 12 5l8 6.5V20H4z",
    map: "M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10zm0-8.2a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z",
    saved: "M7 4h10v16l-5-3-5 3z",
    profile: "M12 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 12 12zm-6.5 8c.6-3 3.2-4.6 6.5-4.6s5.9 1.6 6.5 4.6",
  };
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d={paths[id]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function BottomNav({ tab, onChange }: { tab: AppTab; onChange: (tab: AppTab) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Primary">
      {TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`bottom-nav-btn ${tab === item.id ? "is-active" : ""} ${item.id === "scan" ? "is-scan" : ""}`}
          aria-current={tab === item.id ? "page" : undefined}
          onClick={() => onChange(item.id)}
        >
          <span className="bottom-nav-icon" aria-hidden="true">
            <TabIcon id={item.id} />
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}
