import type { IconKind } from "./categories";

const STROKE = "#30221C";

function svg(body: string, viewBox = "0 0 32 32") {
  return `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;
}

function verifiedPlateBody() {
  return `
    <rect x="1.2" y="2.2" width="69.6" height="43.6" rx="11" fill="#12383E"/>
    <rect x="2.6" y="3.6" width="66.8" height="40.8" rx="9.6" fill="#C4DCE6"/>
    <rect x="3.4" y="4.3" width="65.2" height="18" rx="8.4" fill="#EEF7FA"/>
    <rect x="5.4" y="6.6" width="61.2" height="35.2" rx="8" fill="#22C7DC"/>
    <rect x="5.4" y="6.6" width="61.2" height="18.4" rx="8" fill="#4AEDD9"/>
    <path d="M10 10.2c8.4-3.4 22-3.6 34.6-.4-7.2 4.6-18.4 6.4-32.2 4.2z" fill="#EEF7FA" opacity="0.72"/>
    <path d="M58.4 9.4l1.5 3.1 3.4.4-2.5 2.3.7 3.3-3.1-1.7-3.1 1.7.7-3.3-2.5-2.3 3.4-.4z" fill="#EEF7FA"/>
    <rect x="8.2" y="18.4" width="55.6" height="16.2" rx="4.2" fill="#0E3F46"/>
    <rect x="8.2" y="18.4" width="55.6" height="5.2" rx="4.2" fill="#7FEBF5" opacity="0.28"/>
    <text x="36" y="30.1" text-anchor="middle" font-family="Source Sans 3, Arial, sans-serif" font-size="9.4" font-weight="800" letter-spacing="0.7" fill="#F7FEFF">VERIFIED</text>
  `;
}

function plateBody(fill: string, well: string) {
  return `
    <path d="M5.2 6.4v6.2M3.8 6.4v3.4M6.6 6.4v3.4M5.2 12.6v12.2" stroke="${STROKE}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M26.8 6.6c1.5 1.8 1.5 4.2 0 5.8v12.4" stroke="${STROKE}" stroke-width="1.6" stroke-linecap="round" fill="none"/>
    <circle cx="16" cy="17" r="8.4" fill="${fill}" stroke="${STROKE}" stroke-width="1.7"/>
    <circle cx="16" cy="17" r="5.1" fill="${well}" stroke="${STROKE}" stroke-width="1.15"/>
  `;
}

export const ICON_MARKUP: Record<IconKind, string> = {
  "raw-milk": svg(`
    <path d="M12.2 3.2h7.6v2.4l1.8 2.6v16.2c0 2.2-1.7 3.8-3.8 3.8h-3.6c-2.1 0-3.8-1.6-3.8-3.8V8.2l1.8-2.6V3.2z" fill="#fffdf8" stroke="${STROKE}" stroke-width="1.7" stroke-linejoin="round"/>
    <rect x="11.6" y="2.2" width="8.8" height="2.2" rx="0.7" fill="${STROKE}"/>
    <ellipse cx="13.6" cy="15.2" rx="2.1" ry="2.7" fill="${STROKE}"/>
    <ellipse cx="18.8" cy="20.4" rx="1.7" ry="2.2" fill="${STROKE}"/>
    <path d="M12.4 9.2h7.2" stroke="${STROKE}" stroke-width="1.2" stroke-linecap="round"/>
  `),
  beef: svg(`
    <path d="M5.4 15.2c.2-3.6 3.2-6 7.6-6 3.2 0 5.6 1.4 6.6 3.6" fill="#8B5A2B" stroke="${STROKE}" stroke-width="1.55" stroke-linejoin="round"/>
    <ellipse cx="13.2" cy="16.6" rx="8.1" ry="5.3" fill="#8B5A2B" stroke="${STROKE}" stroke-width="1.55"/>
    <circle cx="23.4" cy="13.4" r="3.5" fill="#8B5A2B" stroke="${STROKE}" stroke-width="1.5"/>
    <ellipse cx="26.6" cy="14.6" rx="2.2" ry="1.55" fill="#D2B48C" stroke="${STROKE}" stroke-width="1.2"/>
    <circle cx="27.2" cy="14.5" r="0.45" fill="${STROKE}"/>
    <circle cx="23.8" cy="12.6" r="0.7" fill="${STROKE}"/>
    <path d="M21.4 10.4c-.6-2.1.6-3.5 2.2-3.3M25.2 10.2c1-1.8 2.8-2 3.6-.6" stroke="${STROKE}" stroke-width="1.45" fill="none" stroke-linecap="round"/>
    <ellipse cx="20.8" cy="12.8" rx="1.35" ry="0.85" fill="#C4A574" stroke="${STROKE}" stroke-width="1.1"/>
    <path d="M7.4 20.8v4.4M11.3 21.4v4M15.4 21.3v4.1M18.8 20.6v4.5" stroke="${STROKE}" stroke-width="1.65" stroke-linecap="round"/>
    <path d="M5.2 14.6c-1.7-.2-2.7 1.2-2.1 2.5" stroke="${STROKE}" stroke-width="1.45" fill="none" stroke-linecap="round"/>
    <ellipse cx="13.8" cy="21.1" rx="2.3" ry="1.25" fill="#E8C4B0" stroke="${STROKE}" stroke-width="1.05"/>
    <ellipse cx="10.2" cy="15.4" rx="2.1" ry="1.45" fill="#F3E7D7"/>
    <ellipse cx="16.4" cy="17.8" rx="1.6" ry="1.15" fill="#C4A574"/>
  `),
  chicken: svg(`
    <path d="M8.4 18.2c0-4.2 3.2-7.2 7.6-7.2 3.2 0 5.6 1.6 6.6 4.1l2.8-.4-1.2 2.2 1.6 1.3-2.6.6c-.4 3.2-3.2 5.6-7.2 5.6-4.2 0-7.6-2.6-7.6-6.2z" fill="#D4A017" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M20.8 12.4c.2-1.8 1.4-3.2 3-3.4.4 1.2-.1 2.4-1 3.2" fill="#C4472D" stroke="${STROKE}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M23.8 15.2l2.6.5-2.4 1.1" fill="#E0B325" stroke="${STROKE}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="21.6" cy="14.6" r="0.7" fill="${STROKE}"/>
    <path d="M8.6 17.2c-2.2-.2-3.8-1.6-4-3.4 2 .2 3.6 1.2 4.4 2.8" fill="#C4922A" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M13.2 24.2v3M17.2 24.2v3" stroke="${STROKE}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M12.2 27.2h2.2M16.2 27.2h2.2" stroke="${STROKE}" stroke-width="1.4" stroke-linecap="round"/>
  `),
  pork: svg(`
    <path d="M6.8 16.6c0-3.8 3.4-6.6 8.2-6.6 4.2 0 7.4 2.2 8.2 5.4l2.6.4c.8.2 1.2 1 1 1.8-.2.7-.9 1.1-1.6 1l-2.2-.3c-.8 3.2-3.8 5.3-7.8 5.3-4.8 0-8.4-2.8-8.4-7z" fill="#E7A0A8" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M22.8 14.6c1.8-.2 3.2.8 3.4 2.2.1 1.2-.8 2.1-2.1 2.2" fill="#F0B7BC" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="24.4" cy="16.4" r="0.55" fill="${STROKE}"/>
    <circle cx="25.6" cy="16.5" r="0.55" fill="${STROKE}"/>
    <path d="M10.2 11.2c-.2-1.8 1-3.2 2.6-3.4.2 1.4-.4 2.6-1.4 3.4" fill="#E7A0A8" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="18.6" cy="14.8" r="0.7" fill="${STROKE}"/>
    <path d="M7.2 16.2c-1.8-.8-2.2-2.4-1.2-3.4" stroke="${STROKE}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M10.4 22.6v3M14.6 23.2v2.6M18.8 22.8v3" stroke="${STROKE}" stroke-width="1.5" stroke-linecap="round"/>
  `),
  "plate-organic": svg(plateBody("#2F6B3A", "#E7F2E4")),
  "plate-seed-oil": svg(plateBody("#F0C43A", "#FFF4C8")),
  "plate-other": svg(plateBody("#C47B2B", "#F8E6C8")),
  grocery: svg(`
    <path d="M8.2 13.2h15.6l-1.4 11.2H9.6L8.2 13.2z" fill="#2F6B3A" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M11.2 13.2c0-3.4 2-5.6 4.8-5.6s4.8 2.2 4.8 5.6" fill="none" stroke="${STROKE}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M10.4 17.2h11.2M10.8 20.6h10.4" stroke="#F4F0E4" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M16 8.2c1.6-2.4 4.2-2.6 5.4-1.2-1.8.4-3.2 1.6-3.8 3.4" fill="#7DAB6A" stroke="${STROKE}" stroke-width="1.1" stroke-linejoin="round"/>
  `),
  "plate-verified": svg(verifiedPlateBody(), "0 0 72 48"),
  market: svg(`
    <path d="M4.6 14.2L16 5.4l11.4 8.8H4.6z" fill="#C47B2B" stroke="${STROKE}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M8.2 14.2L16 8.2l2.2 6H8.2zm7.8 0L16 8.2l5.6 6h-5.6z" fill="#D2B48C" stroke="${STROKE}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M7.2 14.2v11.2M24.8 14.2v11.2" stroke="${STROKE}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M6.2 25.4h19.6" stroke="${STROKE}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M10.4 25.4v-5.2h11.2v5.2" fill="#F3E7D7" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M10.4 20.2h11.2" stroke="#A65D3B" stroke-width="1.4"/>
  `),
};

export function PlaceIcon({
  kind,
  size = 22,
  title,
}: {
  kind: IconKind;
  size?: number;
  title?: string;
}) {
  const verified = kind === "plate-verified";
  return (
    <span
      className={`place-icon place-icon-${kind}`}
      style={verified ? { width: Math.round(size * 1.5), height: size } : { width: size, height: size }}
      title={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: ICON_MARKUP[kind] }}
    />
  );
}

export function mapPinHtml(kind: IconKind, selected: boolean) {
  const verified = kind === "plate-verified" ? " is-verified" : "";
  return `<span class="map-pin-icon${verified} ${selected ? "is-selected" : ""}">${ICON_MARKUP[kind]}</span>`;
}
