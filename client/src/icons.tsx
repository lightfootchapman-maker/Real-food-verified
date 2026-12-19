import type { IconKind } from "./categories";

const STROKE = "#2B1D16";
const STROKE_W = "1.7";

function svg(body: string, viewBox = "0 0 32 32") {
  return `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;
}

function verifiedPlateBody() {
  return `
    <path d="M36 2.4 68.4 14.2v19.6L36 45.6 3.6 33.8V14.2L36 2.4z" fill="#5E6A74"/>
    <path d="M36 4.6 65.6 15.4v16.8L36 43.4 6.4 32.2V15.4L36 4.6z" fill="#D5DDE3"/>
    <path d="M36 6.8 62.8 16.6v14.4L36 41.2 9.2 31V16.6L36 6.8z" fill="#F4F7F8"/>
    <path d="M36 8.6 59.8 17.4v12.4L36 39.2 12.2 29.8V17.4L36 8.6z" fill="#C5D0D8"/>
    <path d="M18.4 16.2 36 10.4l17.6 5.8-8.8 3.2H27.2z" fill="#FFFFFF" opacity="0.72"/>
    <path d="M36 12.2 39.1 18.6l7 .8-5.2 4.8 1.4 6.9L36 27.6l-6.3 3.5 1.4-6.9-5.2-4.8 7-.8z" fill="#8A97A3" stroke="#5E6A74" stroke-width="0.8" stroke-linejoin="round"/>
    <rect x="14.4" y="28.6" width="43.2" height="9.4" rx="2.4" fill="#3E4A54"/>
    <text x="36" y="35.4" text-anchor="middle" font-family="Source Sans 3, Arial, sans-serif" font-size="6.4" font-weight="800" letter-spacing="0.6" fill="#F7F9FB">VERIFIED</text>
  `;
}

function plateBody(fill: string, well: string) {
  return `
    <path d="M5.4 6.6v6M4.1 6.6v3.2M6.7 6.6v3.2M5.4 12.6v12" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round"/>
    <path d="M26.6 6.8c1.4 1.7 1.4 4 0 5.6v12.2" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round" fill="none"/>
    <circle cx="16" cy="17.1" r="8.2" fill="${fill}" stroke="${STROKE}" stroke-width="${STROKE_W}"/>
    <circle cx="16" cy="17.1" r="5" fill="${well}" stroke="${STROKE}" stroke-width="1.15"/>
  `;
}

export const ICON_MARKUP: Record<IconKind, string> = {
  "raw-milk": svg(`
    <path d="M12.1 3.4h7.8v2.3l1.7 2.5v16.1c0 2.1-1.6 3.7-3.7 3.7h-3.8c-2.1 0-3.7-1.6-3.7-3.7V8.2l1.7-2.5V3.4z" fill="#fffdf8" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <rect x="11.5" y="2.3" width="9" height="2.1" rx="0.7" fill="${STROKE}"/>
    <ellipse cx="13.6" cy="15.3" rx="2" ry="2.6" fill="${STROKE}"/>
    <ellipse cx="18.7" cy="20.3" rx="1.6" ry="2.1" fill="${STROKE}"/>
    <path d="M12.5 9.3h7" stroke="${STROKE}" stroke-width="1.2" stroke-linecap="round"/>
  `),
  beef: svg(`
    <path d="M5.5 15.3c.2-3.5 3.1-5.9 7.5-5.9 3.1 0 5.5 1.4 6.5 3.5" fill="#8B5A2B" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <ellipse cx="13.2" cy="16.6" rx="8" ry="5.2" fill="#8B5A2B" stroke="${STROKE}" stroke-width="${STROKE_W}"/>
    <circle cx="23.3" cy="13.5" r="3.4" fill="#8B5A2B" stroke="${STROKE}" stroke-width="1.5"/>
    <ellipse cx="26.5" cy="14.6" rx="2.1" ry="1.5" fill="#D2B48C" stroke="${STROKE}" stroke-width="1.2"/>
    <circle cx="27.1" cy="14.5" r="0.45" fill="${STROKE}"/>
    <circle cx="23.7" cy="12.7" r="0.7" fill="${STROKE}"/>
    <path d="M21.4 10.5c-.6-2 .6-3.4 2.1-3.2M25.1 10.3c1-1.7 2.7-1.9 3.5-.6" stroke="${STROKE}" stroke-width="1.45" fill="none" stroke-linecap="round"/>
    <ellipse cx="20.8" cy="12.9" rx="1.3" ry="0.8" fill="#C4A574" stroke="${STROKE}" stroke-width="1.1"/>
    <path d="M7.5 20.8v4.3M11.3 21.4v3.9M15.3 21.3v4M18.7 20.6v4.4" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round"/>
    <path d="M5.3 14.7c-1.6-.2-2.6 1.2-2 2.4" stroke="${STROKE}" stroke-width="1.45" fill="none" stroke-linecap="round"/>
    <ellipse cx="13.8" cy="21.1" rx="2.2" ry="1.2" fill="#E8C4B0" stroke="${STROKE}" stroke-width="1.05"/>
    <ellipse cx="10.3" cy="15.4" rx="2" ry="1.4" fill="#F3E7D7"/>
    <ellipse cx="16.3" cy="17.8" rx="1.5" ry="1.1" fill="#C4A574"/>
  `),
  chicken: svg(`
    <path d="M8.5 18.2c0-4.1 3.1-7.1 7.5-7.1 3.1 0 5.5 1.6 6.5 4l2.7-.4-1.2 2.2 1.6 1.2-2.5.6c-.4 3.1-3.2 5.5-7.1 5.5-4.1 0-7.5-2.6-7.5-6z" fill="#D4A017" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M20.8 12.5c.2-1.7 1.3-3.1 2.9-3.3.4 1.2-.1 2.3-1 3.1" fill="#C4472D" stroke="${STROKE}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M23.7 15.2l2.5.5-2.3 1.1" fill="#E0B325" stroke="${STROKE}" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="21.6" cy="14.6" r="0.7" fill="${STROKE}"/>
    <path d="M8.7 17.2c-2.1-.2-3.7-1.5-3.9-3.3 1.9.2 3.5 1.2 4.3 2.7" fill="#C4922A" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M13.2 24.2v2.9M17.1 24.2v2.9" stroke="${STROKE}" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M12.2 27.1h2.1M16.1 27.1h2.1" stroke="${STROKE}" stroke-width="1.4" stroke-linecap="round"/>
  `),
  pork: svg(`
    <path d="M6.9 16.6c0-3.7 3.3-6.5 8.1-6.5 4.1 0 7.3 2.2 8.1 5.3l2.5.4c.8.2 1.2 1 1 1.7-.2.7-.9 1.1-1.6 1l-2.1-.3c-.8 3.1-3.8 5.2-7.7 5.2-4.7 0-8.3-2.8-8.3-6.8z" fill="#E7A0A8" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M22.8 14.7c1.7-.2 3.1.8 3.3 2.1.1 1.2-.8 2-2 2.1" fill="#F0B7BC" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="24.4" cy="16.4" r="0.55" fill="${STROKE}"/>
    <circle cx="25.5" cy="16.5" r="0.55" fill="${STROKE}"/>
    <path d="M10.3 11.3c-.2-1.7 1-3.1 2.5-3.3.2 1.3-.4 2.5-1.3 3.3" fill="#E7A0A8" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="18.6" cy="14.8" r="0.7" fill="${STROKE}"/>
    <path d="M7.3 16.2c-1.7-.8-2.1-2.3-1.2-3.3" stroke="${STROKE}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M10.5 22.6v2.9M14.6 23.1v2.5M18.7 22.8v2.9" stroke="${STROKE}" stroke-width="1.5" stroke-linecap="round"/>
  `),
  "plate-organic": svg(plateBody("#2F6B3A", "#E7F2E4")),
  "plate-seed-oil": svg(plateBody("#F0C43A", "#FFF4C8")),
  "plate-other": svg(plateBody("#C47B2B", "#F8E6C8")),
  grocery: svg(`
    <path d="M6.4 13.4h19.2l-1.8 11.4H8.2L6.4 13.4z" fill="#F3E7D7" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M8.2 13.4c.2-3.6 3.2-6.2 7.8-6.2s7.6 2.6 7.8 6.2" fill="none" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round"/>
    <path d="M9.2 17.4h13.6M9.6 20.8h12.8" stroke="#A65D3B" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M12.4 10.2c1.4-2.2 3.8-2.4 5-1.1-1.6.4-2.9 1.5-3.4 3.1" fill="#7DAB6A" stroke="${STROKE}" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="20.8" cy="11.4" r="1.7" fill="#C4472D" stroke="${STROKE}" stroke-width="1.05"/>
  `),
  "plate-verified": svg(verifiedPlateBody(), "0 0 72 48"),
  market: svg(`
    <path d="M4.8 14.1 16 5.5l11.2 8.6H4.8z" fill="#C47B2B" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M8.3 14.1 16 8.3l2.1 5.8H8.3zm7.7 0L16 8.3l5.5 5.8h-5.5z" fill="#D2B48C" stroke="${STROKE}" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M7.3 14.1v11.1M24.7 14.1v11.1" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round"/>
    <path d="M6.3 25.3h19.4" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round"/>
    <path d="M10.5 25.3v-5.1h11v5.1" fill="#F3E7D7" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M10.5 20.2h11" stroke="#A65D3B" stroke-width="1.35"/>
  `),
  farm: svg(`
    <path d="M4.8 14.6 16 5.2l11.2 9.4H4.8z" fill="#A65D3B" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M7.2 14.6h17.6v11.2H7.2z" fill="#D2B48C" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M13.2 25.8v-6.4h5.6v6.4" fill="#8A4C30" stroke="${STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
    <rect x="14.4" y="16.4" width="3.2" height="3.2" rx="0.4" fill="#FAF4E8" stroke="${STROKE}" stroke-width="1.1"/>
    <path d="M16 5.2v3.2" stroke="${STROKE}" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M5.4 25.8h21.2" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linecap="round"/>
    <path d="M24.6 18.2c1.6.2 2.8 1.4 2.8 3v4.6" stroke="${STROKE}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
  `),
  "corn-soy": svg(`
    <path d="M9.2 8.2c2.4 1.2 3.6 3.8 3.4 7.2-.2 3.2-1.6 5.6-3.6 6.8-2-1.2-3.4-3.6-3.6-6.8-.2-3.4 1-6 3.8-7.2z" fill="#E0B325" stroke="${STROKE}" stroke-width="${STROKE_W}" stroke-linejoin="round"/>
    <path d="M9.2 10.4v10.4M7.4 12.2h3.6M7.2 15.2h4M7.4 18.2h3.6" stroke="${STROKE}" stroke-width="1.05" stroke-linecap="round"/>
    <ellipse cx="22.4" cy="12.4" rx="3.3" ry="2.4" fill="#7A8450" stroke="${STROKE}" stroke-width="1.25" transform="rotate(-28 22.4 12.4)"/>
    <ellipse cx="24.6" cy="17.2" rx="3.3" ry="2.4" fill="#8A945C" stroke="${STROKE}" stroke-width="1.25" transform="rotate(18 24.6 17.2)"/>
    <ellipse cx="21.2" cy="21.4" rx="3.2" ry="2.3" fill="#7A8450" stroke="${STROKE}" stroke-width="1.25" transform="rotate(-12 21.2 21.4)"/>
    <path d="M6.2 25.6 25.8 6.4" stroke="#A65D3B" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M6.2 25.6 25.8 6.4" stroke="#FAF4E8" stroke-width="0.8" stroke-linecap="round"/>
  `),
};

export const SHIELD_MARKUP = {
  platinum: svg(`
    <path d="M16 2.6 27.4 7v8.2c0 6.4-4.4 11.2-11.4 13.6C8.9 26.4 4.6 21.6 4.6 15.2V7L16 2.6z" fill="#5E6A74"/>
    <path d="M16 4.2 25.8 8v7c0 5.5-3.7 9.6-9.8 11.7C9.9 24.6 6.2 20.5 6.2 15V8L16 4.2z" fill="#E8EEF2"/>
    <path d="M16 6.2 23.8 9.2v5.6c0 4.4-2.9 7.7-7.8 9.4-4.9-1.7-7.8-5-7.8-9.4V9.2L16 6.2z" fill="#C5D0D8"/>
    <path d="M16 10.2 17.7 13.7l3.8.4-2.8 2.6.8 3.7L16 18.6l-3.5 1.8.8-3.7-2.8-2.6 3.8-.4z" fill="#F7F9FB" stroke="#5E6A74" stroke-width="0.7" stroke-linejoin="round"/>
  `),
  confirmed: svg(`
    <path d="M16 2.8 27.2 7.1v8c0 6.3-4.3 11-11.2 13.4C9.1 26.1 4.8 21.4 4.8 15.1v-8L16 2.8z" fill="#8A4C30"/>
    <path d="M16 4.6 25.4 8.2v6.7c0 5.3-3.6 9.3-9.4 11.4C10.2 24.2 6.6 20.2 6.6 14.9V8.2L16 4.6z" fill="#A65D3B"/>
    <path d="M11.2 15.4 14.4 18.6 21 11.8" fill="none" stroke="#FAF4E8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  community: svg(`
    <path d="M16 2.8 27.2 7.1v8c0 6.3-4.3 11-11.2 13.4C9.1 26.1 4.8 21.4 4.8 15.1v-8L16 2.8z" fill="#8A4C30"/>
    <path d="M16 4.6 25.4 8.2v6.7c0 5.3-3.6 9.3-9.4 11.4C10.2 24.2 6.6 20.2 6.6 14.9V8.2L16 4.6z" fill="#D2B48C"/>
    <circle cx="12.4" cy="14.2" r="2.1" fill="#30221C"/>
    <circle cx="19.6" cy="14.2" r="2.1" fill="#30221C"/>
    <path d="M9.4 20.2c.6-2.2 2.2-3.3 3.8-3.3s3.1 1.1 3.6 3.3M16.2 20.2c.5-2 1.9-3.1 3.4-3.1 1.6 0 3 1.1 3.6 3.1" fill="none" stroke="#30221C" stroke-width="1.3" stroke-linecap="round"/>
  `),
  directory: svg(`
    <path d="M16 2.8 27.2 7.1v8c0 6.3-4.3 11-11.2 13.4C9.1 26.1 4.8 21.4 4.8 15.1v-8L16 2.8z" fill="#DCC7AA" stroke="#2B1D16" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M16 5.2 24.6 8.5v6.2c0 4.8-3.2 8.4-8.6 10.3-5.4-1.9-8.6-5.5-8.6-10.3V8.5L16 5.2z" fill="#F8F3E9" stroke="#2B1D16" stroke-width="1.1"/>
    <path d="M12.2 12.4h7.6M12.2 16h7.6M12.2 19.4h5.2" stroke="#2B1D16" stroke-width="1.5" stroke-linecap="round"/>
  `),
  unverified: svg(`
    <path d="M16 2.8 27.2 7.1v8c0 6.3-4.3 11-11.2 13.4C9.1 26.1 4.8 21.4 4.8 15.1v-8L16 2.8z" fill="#FFFCF7" stroke="#2B1D16" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M16 5.2 24.6 8.5v6.2c0 4.8-3.2 8.4-8.6 10.3-5.4-1.9-8.6-5.5-8.6-10.3V8.5L16 5.2z" fill="none" stroke="#6D5344" stroke-width="1.15"/>
    <path d="M11.4 15.6h9.2" stroke="#2B1D16" stroke-width="2" stroke-linecap="round"/>
  `),
} as const;

export type ShieldKind = keyof typeof SHIELD_MARKUP;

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

export function ShieldIcon({ kind, size = 18, title }: { kind: ShieldKind; size?: number; title?: string }) {
  return (
    <span
      className={`shield-icon shield-icon-${kind}`}
      style={{ width: size, height: size }}
      title={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: SHIELD_MARKUP[kind] }}
    />
  );
}

export function mapPinHtml(kind: IconKind, selected: boolean) {
  const verified = kind === "plate-verified" ? " is-verified" : "";
  return `<span class="map-pin-icon${verified} ${selected ? "is-selected" : ""}">${ICON_MARKUP[kind]}</span>`;
}
