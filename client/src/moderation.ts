export const REPORT_REASONS = [
  "Inaccurate info",
  "Spam",
  "Offensive or inappropriate",
  "Other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export type ContentKind = "place-comment" | "product-review" | "place-note";

export type ContentReport = {
  id: string;
  kind: ContentKind;
  contentId: string;
  author: string;
  reason: ReportReason;
  createdAt: string;
};

export type BlockedAuthor = {
  author: string;
  blockedAt: string;
};

const REPORTS_KEY = "rfv-content-reports";
const HIDDEN_KEY = "rfv-hidden-content";
const BLOCKED_KEY = "rfv-blocked-authors";
export const MODERATION_EVENT = "rfv-moderation-changed";
export const TOAST_EVENT = "rfv-toast";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

function notifyModerationChanged() {
  window.dispatchEvent(new Event(MODERATION_EVENT));
}

export function showAppToast(message: string) {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: message }));
}

export function normalizeAuthor(author: string) {
  return author.trim().replace(/\s+/g, " ").toLowerCase();
}

export function contentKey(kind: ContentKind, contentId: string) {
  return `${kind}:${contentId}`;
}

export function listReports(): ContentReport[] {
  const rows = readJson<ContentReport[]>(REPORTS_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export function listHiddenContent(): string[] {
  const rows = readJson<string[]>(HIDDEN_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export function listBlockedAuthors(): BlockedAuthor[] {
  const rows = readJson<BlockedAuthor[]>(BLOCKED_KEY, []);
  return Array.isArray(rows) ? rows.filter((row) => row?.author) : [];
}

export function isAuthorBlocked(author: string) {
  const key = normalizeAuthor(author);
  if (!key) return false;
  return listBlockedAuthors().some((row) => normalizeAuthor(row.author) === key);
}

export function isContentHidden(kind: ContentKind, contentId: string, author: string) {
  if (isAuthorBlocked(author)) return true;
  return listHiddenContent().includes(contentKey(kind, contentId));
}

export function hideContent(kind: ContentKind, contentId: string) {
  const key = contentKey(kind, contentId);
  const hidden = listHiddenContent();
  if (!hidden.includes(key)) writeJson(HIDDEN_KEY, [...hidden, key]);
  notifyModerationChanged();
}

export function saveReport(input: {
  kind: ContentKind;
  contentId: string;
  author: string;
  reason: ReportReason;
}) {
  const report: ContentReport = {
    id: `report-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    kind: input.kind,
    contentId: input.contentId,
    author: input.author.trim() || "Unknown",
    reason: input.reason,
    createdAt: new Date().toISOString(),
  };
  writeJson(REPORTS_KEY, [...listReports(), report]);
  hideContent(input.kind, input.contentId);
  return report;
}

export function blockAuthor(author: string) {
  const name = author.trim();
  if (!name) return listBlockedAuthors();
  const key = normalizeAuthor(name);
  const current = listBlockedAuthors().filter((row) => normalizeAuthor(row.author) !== key);
  const next = [...current, { author: name, blockedAt: new Date().toISOString() }];
  writeJson(BLOCKED_KEY, next);
  notifyModerationChanged();
  return next;
}

export function unblockAuthor(author: string) {
  const key = normalizeAuthor(author);
  const next = listBlockedAuthors().filter((row) => normalizeAuthor(row.author) !== key);
  writeJson(BLOCKED_KEY, next);
  notifyModerationChanged();
  return next;
}

export function placeNoteAuthor(placeName: string) {
  return `Community note · ${placeName}`.slice(0, 80);
}
