import crypto from "node:crypto";
import {
  createSession,
  deleteSession,
  getSessionUser,
  upsertUser,
} from "./db.js";

const SESSION_COOKIE = "rfv_session";
const STATE_COOKIE = "rfv_oauth_state";
const SESSION_DAYS = 30;

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function authConfig(req) {
  const origin = requestOrigin(req);
  return {
    googleReady: googleConfigured(),
    demoFallback: !googleConfigured(),
    callbackUrl: `${origin}/api/auth/google/callback`,
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  };
}

export function requestOrigin(req) {
  if (process.env.PUBLIC_ORIGIN) return String(process.env.PUBLIC_ORIGIN).replace(/\/$/, "");
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "127.0.0.1").split(",")[0].trim();
  return `${proto}://${host}`;
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function readCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function cookieSecure(req) {
  return requestOrigin(req).startsWith("https://");
}

function setCookie(res, req, name, value, maxAgeSec) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (cookieSecure(req)) parts.push("Secure");
  res.append("Set-Cookie", parts.join("; "));
}

function clearCookie(res, req, name) {
  const parts = [`${name}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (cookieSecure(req)) parts.push("Secure");
  res.append("Set-Cookie", parts.join("; "));
}

export function readSessionUser(req) {
  const cookies = readCookies(req);
  const header = String(req.headers.authorization || "");
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const token = cookies[SESSION_COOKIE] || bearer;
  if (!token || token.startsWith("rfv_")) return null;
  return getSessionUser(hashToken(token));
}

export function issueSession(res, req, user) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  createSession(user.id, hashToken(token), expires);
  setCookie(res, req, SESSION_COOKIE, token, SESSION_DAYS * 24 * 60 * 60);
  return token;
}

export function clearSession(req, res) {
  const cookies = readCookies(req);
  if (cookies[SESSION_COOKIE]) deleteSession(hashToken(cookies[SESSION_COOKIE]));
  clearCookie(res, req, SESSION_COOKIE);
}

export function startGoogleAuth(req, res) {
  if (!googleConfigured()) {
    res.redirect("/?auth=preview");
    return;
  }
  const origin = requestOrigin(req);
  const redirectUri = `${origin}/api/auth/google/callback`;
  const state = crypto.randomBytes(16).toString("hex");
  setCookie(res, req, STATE_COOKIE, `${state}|${redirectUri}`, 600);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

export async function finishGoogleAuth(req, res) {
  const fail = (message) => res.redirect(`/?authError=${encodeURIComponent(message)}`);
  if (!googleConfigured()) return fail("Google sign-in is not configured yet.");
  const cookies = readCookies(req);
  const stored = String(cookies[STATE_COOKIE] || "");
  clearCookie(res, req, STATE_COOKIE);
  const [expectedState, redirectUri] = stored.split("|");
  if (!expectedState || expectedState !== String(req.query.state || "")) {
    return fail("Google sign-in could not be verified. Try again.");
  }
  if (req.query.error) return fail("Google sign-in was cancelled.");
  const code = String(req.query.code || "");
  if (!code) return fail("Google did not return a sign-in code.");

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri || `${requestOrigin(req)}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    const tokenPayload = await tokenRes.json();
    if (!tokenRes.ok || !tokenPayload.access_token) {
      return fail("Google sign-in failed while exchanging the sign-in code.");
    }
    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profileRes.ok || !profile.sub || !profile.email) {
      return fail("Google did not return an account profile.");
    }
    const user = upsertUser({
      googleSub: profile.sub,
      email: profile.email,
      name: profile.name || profile.email,
      avatarUrl: profile.picture || "",
      provider: "google",
    });
    issueSession(res, req, user);
    res.redirect("/?signedIn=1");
  } catch (err) {
    console.error("Google sign-in failed", err);
    fail("Google sign-in is unavailable right now.");
  }
}

export function startDemoAuth(req, res) {
  if (googleConfigured()) {
    res.status(409).json({ error: "Google sign-in is configured. Use Continue with Google." });
    return;
  }
  const demoKey = String(req.body?.demoKey || "").trim() || crypto.randomBytes(8).toString("hex");
  const user = upsertUser({
    googleSub: `demo:${demoKey}`,
    email: `preview-${demoKey.slice(0, 8)}@realfoodverified.local`,
    name: "Preview Google User",
    avatarUrl: "",
    provider: "demo",
  });
  issueSession(res, req, user);
  res.json({ user: publicUser(user), demoKey, preview: true });
}

export function startEmailAuth(req, res) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.length > 120) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  const name = String(req.body?.name || "").trim() || email.split("@")[0];
  const user = upsertUser({
    googleSub: `email:${email}`,
    email,
    name,
    avatarUrl: "",
    provider: "email",
  });
  issueSession(res, req, user);
  res.json({ user: publicUser(user) });
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    provider: user.provider,
    preview: user.provider === "demo",
  };
}
