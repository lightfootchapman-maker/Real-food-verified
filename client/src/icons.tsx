import type { CSSProperties } from "react";
import type { IconKind } from "./categories";

const WHITE = "#FFFFFF";

export const ICON_COLORS: Record<IconKind, string> = {
  "plate-seed-oil": "#B4532A",
  "plate-organic": "#2F6F45",
  "plate-other": "#8A4C30",
  "plate-verified": "#5C6B76",
  farm: "#265337",
  "raw-milk": "#1D4B73",
  beef: "#2B1D16",
  chicken: "#38241A",
  pork: "#2B1D16",
  grocery: "#B07A28",
  market: "#5E6A3C",
  "corn-soy": "#6E2F4A",
};

function svg(body: string, viewBox = "0 0 32 32") {
  return `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false" shape-rendering="geometricPrecision">${body}</svg>`;
}

function plateSymbol(extra = "") {
  return `
    <rect x="5.1" y="4.2" width="1.7" height="6.2" rx="0.8" fill="${WHITE}"/>
    <rect x="7.6" y="4.2" width="1.7" height="6.2" rx="0.8" fill="${WHITE}"/>
    <rect x="10.1" y="4.2" width="1.7" height="6.2" rx="0.8" fill="${WHITE}"/>
    <rect x="7.2" y="9.6" width="2.5" height="17.6" rx="1.2" fill="${WHITE}"/>
    <circle cx="16.2" cy="16.6" r="7.4" fill="${WHITE}"/>
    <circle cx="16.2" cy="16.6" r="4.3" fill="var(--icon-bg, #B4532A)"/>
    <path d="M23.4 4.4c2.3 0 3.6 1.8 3.6 4.2v3.1h-2.2V27.2h-2.6V8.6c0-2.4 1.1-4.2 1.2-4.2z" fill="${WHITE}"/>
    ${extra}
  `;
}

export const ICON_MARKUP: Record<IconKind, string> = {
  "raw-milk": svg(`
    <rect x="11.2" y="2.6" width="9.6" height="3.1" rx="1" fill="${WHITE}"/>
    <path d="M12.1 5.7h7.8l2.3 3.4v15.2c0 2.5-1.9 4.3-4.3 4.3h-3.8c-2.4 0-4.3-1.8-4.3-4.3V9.1l2.3-3.4z" fill="${WHITE}"/>
    <rect x="12.4" y="14.2" width="7.2" height="2.6" rx="1.3" fill="var(--icon-bg, #1D4B73)"/>
  `),
  beef: svg(`
    <ellipse cx="13.4" cy="16.2" rx="9.2" ry="6.1" fill="${WHITE}"/>
    <circle cx="23.2" cy="13.4" r="4.3" fill="${WHITE}"/>
    <ellipse cx="26.4" cy="15.1" rx="2.5" ry="1.9" fill="${WHITE}"/>
    <path d="M20.4 8.2c.1-2.2 1.6-3.4 3.2-3.1" fill="none" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M24.6 8.4c1.2-1.8 2.9-1.9 3.8-.6" fill="none" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round"/>
    <rect x="7.2" y="20.4" width="2.5" height="7.2" rx="1.1" fill="${WHITE}"/>
    <rect x="11.4" y="20.8" width="2.5" height="6.8" rx="1.1" fill="${WHITE}"/>
    <rect x="16.2" y="20.6" width="2.5" height="7" rx="1.1" fill="${WHITE}"/>
    <path d="M4.6 14.6c-1.8.2-2.6 1.8-1.6 3.1" fill="none" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round"/>
  `),
  chicken: svg(`
    <ellipse cx="14.6" cy="16.8" rx="8.4" ry="6.4" fill="${WHITE}"/>
    <circle cx="22.4" cy="12.2" r="3.7" fill="${WHITE}"/>
    <path d="M21.2 8.8c.3-2.1 1.8-3.4 3.5-3.1-.2 1.5-1.1 2.6-2.4 3.2z" fill="${WHITE}"/>
    <path d="M25.6 12.1 29.2 13.2 25.6 14.4z" fill="${WHITE}"/>
    <rect x="11.4" y="22.2" width="2.3" height="5.6" rx="1" fill="${WHITE}"/>
    <rect x="16.2" y="22.2" width="2.3" height="5.6" rx="1" fill="${WHITE}"/>
    <ellipse cx="6.4" cy="22.8" rx="3.1" ry="3.8" fill="${WHITE}"/>
  `),
  pork: svg(`
    <ellipse cx="14.2" cy="16.4" rx="9.1" ry="6.3" fill="${WHITE}"/>
    <circle cx="23.1" cy="15.2" r="4.1" fill="${WHITE}"/>
    <ellipse cx="26.6" cy="16.4" rx="2.7" ry="2.1" fill="${WHITE}"/>
    <path d="M20.6 10.6c-.2-2.2 1.2-3.6 2.9-3.5.2 1.5-.5 2.7-1.7 3.4z" fill="${WHITE}"/>
    <rect x="8.1" y="21.2" width="2.5" height="6.4" rx="1.1" fill="${WHITE}"/>
    <rect x="13.2" y="21.6" width="2.5" height="6" rx="1.1" fill="${WHITE}"/>
    <rect x="18.1" y="21.2" width="2.5" height="6.4" rx="1.1" fill="${WHITE}"/>
    <path d="M5.2 15.2c-1.8-.7-2.2-2.5-1-3.6" fill="none" stroke="${WHITE}" stroke-width="2.2" stroke-linecap="round"/>
  `),
  "plate-organic": svg(plateSymbol(`<path d="M24.8 7.1c2.8.3 4.5 2.2 4.4 4.8-2.7.2-4.7-1.6-4.9-4.2.1-.3.3-.5.5-.6z" fill="${WHITE}"/>`)),
  "plate-seed-oil": svg(plateSymbol()),
  "plate-other": svg(plateSymbol()),
  grocery: svg(`
    <path d="M5.2 12.6h21.6l-2.1 14.2H7.3L5.2 12.6z" fill="${WHITE}"/>
    <path d="M9.1 12.6c.4-4.1 3.3-6.8 6.9-6.8s6.5 2.7 6.9 6.8" fill="none" stroke="${WHITE}" stroke-width="2.8" stroke-linecap="round"/>
  `),
  "plate-verified": svg(`
    ${plateSymbol()}
    <path d="M16.2 12.4 17.5 15.1l3 .3-2.2 2.1.6 2.9-2.9-1.6-2.9 1.6.6-2.9-2.2-2.1 3-.3z" fill="${WHITE}"/>
  `),
  market: svg(`
    <path d="M3.6 13.6 16 4.4l12.4 9.2H3.6z" fill="${WHITE}"/>
    <rect x="6.2" y="13.6" width="2.6" height="13.2" rx="1" fill="${WHITE}"/>
    <rect x="23.2" y="13.6" width="2.6" height="13.2" rx="1" fill="${WHITE}"/>
    <rect x="5.2" y="25.4" width="21.6" height="2.6" rx="1" fill="${WHITE}"/>
    <path d="M11.4 25.4v-6.4h9.2v6.4" fill="none" stroke="${WHITE}" stroke-width="2.4" stroke-linejoin="round"/>
  `),
  farm: svg(`
    <path d="M3.4 14.8 16 4.2l12.6 10.6H26.2V27.4H5.8V14.8H3.4z" fill="${WHITE}"/>
    <path d="M13.1 27.4v-8.1h5.8v8.1" fill="var(--icon-bg, #265337)"/>
  `),
  "corn-soy": svg(`
    <path d="M16 2.8 28.2 7.4v8.4c0 6.6-4.6 11.5-12.2 14-7.6-2.5-12.2-7.4-12.2-14V7.4L16 2.8z" fill="none" stroke="${WHITE}" stroke-width="2.7" stroke-linejoin="round"/>
    <path d="M10.4 21.4 21.6 10.2M21.6 21.4 10.4 10.2" fill="none" stroke="${WHITE}" stroke-width="2.8" stroke-linecap="round"/>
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

export function iconColor(kind: IconKind) {
  return ICON_COLORS[kind];
}

export function PlaceIcon({
  kind,
  size = 22,
  title,
}: {
  kind: IconKind;
  size?: number;
  title?: string;
}) {
  const style = {
    width: size,
    height: size,
    ["--icon-bg" as string]: ICON_COLORS[kind],
  } as CSSProperties;
  return (
    <span
      className={`place-icon place-icon-${kind}${kind === "plate-verified" ? " is-verified" : ""}`}
      style={style}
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
  return `<span class="map-pin-hit"><span class="map-pin-icon place-icon-${kind}${verified}${selected ? " is-selected" : ""}" style="--icon-bg:${ICON_COLORS[kind]}">${ICON_MARKUP[kind]}</span></span>`;
}
